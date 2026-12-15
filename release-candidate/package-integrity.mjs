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
    const envelope=JSON.parse(readFileSync(join(root,'candidate-release.json'),'utf8'));
    const key=createPublicKey(publicKey);
    if(key.asymmetricKeyType!=='ed25519'||!verify(null,Buffer.from(envelope.payload),key,Buffer.from(envelope.signature,'base64')))
        throw Error('RELEASE_SIGNATURE_INVALID');
    const m=JSON.parse(envelope.payload);
    if(m.schema!==1||m.kind!=='isolated-rehearsal'||m.publishAllowed!==false||
        m.origin!==origin||m.channel!==channel||m.sourceCommit!==sourceCommit||
        !['stable','experimental'].includes(m.channel)||!/^[a-f0-9]{40}$/.test(m.sourceCommit))
        throw Error('RELEASE_SCOPE_MISMATCH');
    const actual=inventory(root).filter(p=>p!=='candidate-release.json');
    if(JSON.stringify(actual.sort())!==JSON.stringify(Object.keys(m.files).sort()))
        throw Error('RELEASE_INVENTORY_MISMATCH');
    if(JSON.stringify(metadata(root,actual))!==JSON.stringify(m.files))throw Error('RELEASE_ASSET_INTEGRITY_CONFLICT');
    return m;
}
