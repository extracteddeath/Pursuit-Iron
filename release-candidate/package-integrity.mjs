// Release candidate trust boundary. A manifest is authenticated only by an
// externally pinned key, never by a key supplied with the package.
import {createHash, sign, verify, createPrivateKey, createPublicKey} from 'node:crypto';
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
export const safePath=p=>typeof p==='string'&&/^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/.test(p)&&
    p.split('/').every(x=>x!=='.'&&x!=='..'&&!x.startsWith('.'));
export function inventory(root,dir=''){
    return readdirSync(join(root,dir)).sort().flatMap(name=>{
        const p=dir?dir+'/'+name:name;
        if(!safePath(p))throw Error('UNSAFE_RELEASE_PATH');
        const stat=lstatSync(join(root,p));
        if(stat.isSymbolicLink())throw Error('RELEASE_SYMLINK_REFUSED');
        if(stat.isDirectory())return inventory(root,p);
        if(!stat.isFile())throw Error('RELEASE_NONFILE_REFUSED');
        return [p];
    });
}
export const metadata=(root,paths)=>Object.fromEntries([...paths].sort().map(p=>{
    if(!safePath(p))throw Error('UNSAFE_RELEASE_PATH');
    const bytes=readFileSync(join(root,p));return [p,{sha256:sha256(bytes),bytes:bytes.length}];
}));
export function signManifest(manifest,privateKey){
    const key=createPrivateKey(privateKey);
    if(key.asymmetricKeyType!=='ed25519')throw Error('ED25519_RELEASE_KEY_REQUIRED');
    const payload=JSON.stringify(manifest);
    return {payload,signature:sign(null,Buffer.from(payload),key).toString('base64')};
}
export function verifyPackage(root,publicKey,{origin,channel,sourceCommit}={}){
    // The workstation verifier must reject malformed signed metadata before
    // any USB server starts, not defer scope validation to browser boot.
    const u=new URL(origin);
    if(u.origin!==origin||u.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||!u.port)
        throw Error('LOCAL_REHEARSAL_ORIGIN_REQUIRED');
    if(!lstatSync(root).isDirectory()||lstatSync(root).isSymbolicLink())throw Error('RELEASE_ROOT_REFUSED');
    const manifestPath=join(root,'candidate-release.json'),stat=lstatSync(manifestPath);
    if(!stat.isFile()||stat.isSymbolicLink()||stat.size>8*1024*1024)throw Error('RELEASE_MANIFEST_FILE_REFUSED');
    const envelope=JSON.parse(readFileSync(manifestPath,'utf8'));
    if(typeof envelope?.payload!=='string'||envelope.payload.length>4*1024*1024||
        typeof envelope.signature!=='string'||!/^[A-Za-z0-9+/]{86}==$/.test(envelope.signature))
        throw Error('RELEASE_ENVELOPE_INVALID');
    const key=createPublicKey(publicKey);
    if(key.asymmetricKeyType!=='ed25519'||!verify(null,Buffer.from(envelope.payload),key,Buffer.from(envelope.signature,'base64')))
        throw Error('RELEASE_SIGNATURE_INVALID');
    const m=JSON.parse(envelope.payload);
    if(m.schema!==1||m.kind!=='isolated-rehearsal'||m.publishAllowed!==false||
        m.origin!==origin||m.channel!==channel||m.sourceCommit!==sourceCommit||
        !['stable','experimental'].includes(m.channel)||!/^[a-f0-9]{40}$/.test(m.sourceCommit))
        throw Error('RELEASE_SCOPE_MISMATCH');
    if(!Number.isSafeInteger(m.sequence)||m.sequence<1||
        m.releaseId!==m.channel+'-'+m.sequence+'-'+m.sourceCommit||
        m.workspaceSchema!==1||!Array.isArray(m.readableWorkspaceSchemas)||!m.readableWorkspaceSchemas.includes(1)||
        m.readableWorkspaceSchemas.some(x=>!Number.isSafeInteger(x)||x<1)||
        !m.files||typeof m.files!=='object'||Array.isArray(m.files)||
        !['index.html','sw.js','manifest.webmanifest','candidate-bootstrap.mjs'].every(p=>Object.hasOwn(m.files,p))||
        Object.entries(m.files).some(([p,x])=>!safePath(p)||!x||!/^[a-f0-9]{64}$/.test(x.sha256??'')||
            !Number.isSafeInteger(x.bytes)||x.bytes<0))
        throw Error('RELEASE_METADATA_INVALID');
    const actual=inventory(root).filter(p=>p!=='candidate-release.json');
    if(JSON.stringify(actual.sort())!==JSON.stringify(Object.keys(m.files).sort()))
        throw Error('RELEASE_INVENTORY_MISMATCH');
    if(JSON.stringify(metadata(root,actual))!==JSON.stringify(m.files))throw Error('RELEASE_ASSET_INTEGRITY_CONFLICT');
    return m;
}
