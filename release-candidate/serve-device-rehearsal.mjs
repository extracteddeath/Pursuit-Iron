// Serve an exact verified isolated package to a USB-connected Android
// device through adb reverse. Never expose a LAN/public listener, accept
// uploads, read personal data, or perform an update/publication.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {verifyPackage,sha256} from './package-integrity.mjs';
const [root,publicKeyPath,origin,channel,sourceCommit]=process.argv.slice(2);
if(!root||!publicKeyPath||!origin||!['stable','experimental'].includes(channel)||!/^[a-f0-9]{40}$/.test(sourceCommit??''))
    throw Error('USAGE: serve-device-rehearsal.mjs PACKAGE PUBLIC_KEY LOOPBACK_ORIGIN CHANNEL EXACT_COMMIT');
const u=new URL(origin);
if(u.origin!==origin||u.protocol!=='http:'||u.hostname!=='127.0.0.1'||!u.port)
    throw Error('USB_LOOPBACK_ONLY');
const manifest=verifyPackage(root,readFileSync(publicKeyPath),{origin,channel,sourceCommit});
const files=new Map();
for(const [path,meta] of Object.entries(manifest.files)){
    const bytes=readFileSync(join(root,path));
    if(bytes.length!==meta.bytes||sha256(bytes)!==meta.sha256)throw Error('DEVICE_PACKAGE_CHANGED');
    files.set(path,bytes);
}
const types={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',
    webmanifest:'application/manifest+json',png:'image/png',svg:'image/svg+xml',ico:'image/x-icon',
    jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',woff:'font/woff',woff2:'font/woff2'};
const server=createServer((req,res)=>{
    try{
        if(req.method!=='GET'||req.headers.host!==u.host)throw Error('REQUEST_SCOPE_REFUSED');
        const url=new URL(req.url,origin);
        if(url.origin!==origin||url.search||url.hash)throw Error('REQUEST_SCOPE_REFUSED');
        const path=url.pathname==='/'?'index.html':url.pathname.slice(1),bytes=files.get(path);
        if(!bytes)throw Error('ASSET_NOT_IN_SIGNED_INVENTORY');
        res.writeHead(200,{'content-type':types[path.split('.').at(-1)]??'application/octet-stream',
            'content-length':bytes.length,'cache-control':'no-store','x-content-type-options':'nosniff'});
        res.end(bytes);
    }catch{res.writeHead(404,{'cache-control':'no-store'});res.end('Not available in verified device rehearsal');}
});
server.listen(Number(u.port),'127.0.0.1',()=>console.log('IRON_USB_DEVICE_REHEARSAL',JSON.stringify({
    origin,releaseId:manifest.releaseId,files:files.size,localOnly:true,published:false,
    instructions:'Use adb reverse tcp:'+u.port+' tcp:'+u.port+' on an explicitly authorized test device. Open the loopback URL in a disposable browser profile.'})));
