import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {generateKeyPairSync} from 'node:crypto';
import {verifyPackage} from './package-integrity.mjs';
const [root,key,origin,channel,sourceCommit]=process.argv.slice(2);
const publicKey=readFileSync(key),options={origin,channel,sourceCommit};
const manifest=verifyPackage(root,publicKey,options);
const file=join(root,'index.html'),bytes=readFileSync(file);
try{
    writeFileSync(file,Buffer.concat([bytes,Buffer.from('corruption')]));
    assert.throws(()=>verifyPackage(root,publicKey,options),/RELEASE_ASSET_INTEGRITY_CONFLICT/);
}finally{writeFileSync(file,bytes);}
const extra=join(root,'unexpected.js');
try{writeFileSync(extra,'throw Error("not authorized");');assert.throws(()=>verifyPackage(root,publicKey,options),/RELEASE_INVENTORY_MISMATCH/);}
finally{unlinkSync(extra);}
const wrong=generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'});
assert.throws(()=>verifyPackage(root,wrong,options),/RELEASE_SIGNATURE_INVALID/);
assert.throws(()=>verifyPackage(root,publicKey,{...options,channel:channel==='stable'?'experimental':'stable'}),/RELEASE_SCOPE_MISMATCH/);
assert.deepEqual(verifyPackage(root,publicKey,options),manifest);
console.log('IRON_PACKAGE_TAMPER_REHEARSAL',JSON.stringify({alteredBytesRefused:true,unexpectedFileRefused:true,
    wrongKeyRefused:true,wrongChannelRefused:true,restoredExactInventory:true}));
