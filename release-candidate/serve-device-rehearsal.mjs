// Serve an exact verified isolated package to a USB-connected Android
// device through adb reverse. Never expose a LAN/public listener, accept
// uploads, read personal data, or perform an update/publication.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {verifyPackage,sha256} from './package-integrity.mjs';
import {createPublicKey,verify} from 'node:crypto';
import {provisionTrustedRouter} from './router-provision.mjs';
const [root,publicKeyPath,origin,channel,sourceCommit,candidateRoot,candidateSourceCommit]=process.argv.slice(2);
if(!root||!publicKeyPath||!origin||!['stable','experimental'].includes(channel)||!/^[a-f0-9]{40}$/.test(sourceCommit??''))
    throw Error('USAGE: serve-device-rehearsal.mjs PACKAGE PUBLIC_KEY LOOPBACK_ORIGIN CHANNEL EXACT_COMMIT');
const u=new URL(origin);
if(u.origin!==origin||u.protocol!=='http:'||u.hostname!=='127.0.0.1'||!u.port)
    throw Error('USB_LOOPBACK_ONLY');
const publicKey=readFileSync(publicKeyPath),key=createPublicKey(publicKey);
function snapshot(root,channel,sourceCommit){
    const manifest=verifyPackage(root,publicKey,{origin,channel,sourceCommit}),files=new Map();
    const envelope=JSON.parse(readFileSync(join(root,'candidate-release.json'),'utf8'));
    if(envelope.payload!==JSON.stringify(manifest)||!verify(null,Buffer.from(envelope.payload),key,Buffer.from(envelope.signature,'base64')))
        throw Error('DEVICE_MANIFEST_CHANGED');
    for(const [path,meta] of Object.entries(manifest.files)){
        const bytes=readFileSync(join(root,path));
        if(bytes.length!==meta.bytes||sha256(bytes)!==meta.sha256)throw Error('DEVICE_PACKAGE_CHANGED');
        files.set(path,bytes);
    }
    return {manifest,files,envelope};
}
const stable=snapshot(root,channel,sourceCommit),{manifest,files}=stable;
let pair=null;
if(candidateRoot!==undefined||candidateSourceCommit!==undefined){
    if(channel!=='stable'||!candidateRoot||! /^[a-f0-9]{40}$/.test(candidateSourceCommit??''))
        throw Error('EXACT_STABLE_AND_EXPERIMENTAL_PAIR_REQUIRED');
    const candidate=snapshot(candidateRoot,'experimental',candidateSourceCommit);
    const provision=provisionTrustedRouter({incumbentRoot:root,candidateRoot,publicKey,origin,
        incumbentSourceCommit:sourceCommit,candidateSourceCommit});
    const pinnedKey=[...key.export({type:'spki',format:'der'})];
    const releases=[stable,candidate].map(x=>({releaseId:x.manifest.releaseId,manifestFingerprint:sha256(JSON.stringify(x.envelope.payload))}));
    if(sha256(JSON.stringify({origin,pinnedKey,releases}))!==provision.approval.trustId)throw Error('DEVICE_PAIR_CHANGED');
    pair={candidate,provision,context:Buffer.from(JSON.stringify({pinnedKey,incumbent:stable.envelope,candidate:candidate.envelope}))};
}
const types={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',
    webmanifest:'application/manifest+json',png:'image/png',svg:'image/svg+xml',ico:'image/x-icon',
    jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',woff:'font/woff',woff2:'font/woff2'};
const server=createServer((req,res)=>{
    try{
        if(req.headers.host!==u.host)throw Error('REQUEST_SCOPE_REFUSED');
        const url=new URL(req.url,origin);
        if(url.origin!==origin||url.hash)throw Error('REQUEST_SCOPE_REFUSED');
        let path=url.pathname==='/'?'index.html':url.pathname.slice(1),bytes,type;
        if(pair&&req.method==='POST'&&!url.search&&req.headers['x-iron-device-pair']==='read-only-v1'&&
            !req.headers['transfer-encoding']&&Number(req.headers['content-length']??0)===0){
            // POST is used only as a data transport through the fixed worker.
            // No request body, upload, mutation, or executable fallback.
            if(path==='__rc_device_pair__/context')bytes=pair.context;
            else if(path.startsWith('__rc_device_pair__/incumbent/'))bytes=files.get(path.slice('__rc_device_pair__/incumbent/'.length));
            else if(path.startsWith('__rc_device_pair__/candidate/'))bytes=pair.candidate.files.get(path.slice('__rc_device_pair__/candidate/'.length));
            type='application/octet-stream';
        }else if(req.method==='GET'){
            if(url.search&&!(path==='index.html'&&['?isolated-update=1','?isolated-provision=1'].includes(url.search)))
                throw Error('REQUEST_SCOPE_REFUSED');
            if(pair&&path==='__rc_route__/worker.js'&&!url.search){bytes=Buffer.from(pair.provision.source);type='text/javascript';}
            else bytes=files.get(path);
        }
        if(!bytes)throw Error('ASSET_NOT_IN_SIGNED_INVENTORY');
        res.writeHead(200,{'content-type':type??types[path.split('.').at(-1)]??'application/octet-stream',
            'content-length':bytes.length,'cache-control':'no-store','x-content-type-options':'nosniff'});
        res.end(bytes);
    }catch{res.writeHead(404,{'cache-control':'no-store'});res.end('Not available in verified device rehearsal');}
});
server.listen(Number(u.port),'127.0.0.1',()=>console.log('IRON_USB_DEVICE_REHEARSAL',JSON.stringify({
    origin,releaseId:manifest.releaseId,files:files.size,localOnly:true,published:false,
    ...(pair?{candidateReleaseId:pair.candidate.manifest.releaseId,operatorApproval:pair.provision.approval,
        provisionPath:'/?isolated-provision=1'}:{}),
    instructions:'Use adb reverse tcp:'+u.port+' tcp:'+u.port+' on an explicitly authorized test device. Open the loopback URL in a disposable browser profile.'})));
