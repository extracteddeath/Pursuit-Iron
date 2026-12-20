import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {metadata,signManifest,sha256} from './package-integrity.mjs';
import {prepareDevicePairKit,verifyDevicePairKit} from './device-pair-kit.mjs';

test('portable USB pair binds external key, exact sources and bytes, never signer',()=>{
    const base=mkdtempSync(join(tmpdir(),'iron-device-kit-'));
    const repo=join(base,'repo'),stableRoot=join(base,'stable-source'),candidateRoot=join(base,'candidate-source'),out=join(base,'kit');
    const origin='http://127.0.0.1:4173',stableCommit='a'.repeat(40),candidateCommit='b'.repeat(40);
    const {privateKey,publicKey}=generateKeyPairSync('ed25519');
    const priv=privateKey.export({type:'pkcs8',format:'pem'}),pub=publicKey.export({type:'spki',format:'pem'});
    const args={out,stableRoot,candidateRoot,publicKey:pub,origin,stableCommit,candidateCommit,repositoryRoot:repo};
    const verifyArgs={root:out,publicKey:pub,origin,stableCommit,candidateCommit};
    try{
        mkdirSync(repo);mkdirSync(stableRoot);mkdirSync(candidateRoot);
        for(const [root,channel,sourceCommit,sequence] of [[stableRoot,'stable',stableCommit,1],[candidateRoot,'experimental',candidateCommit,2]]){
            const paths=['index.html','sw.js','manifest.webmanifest','candidate-bootstrap.mjs'];
            for(const p of paths)writeFileSync(join(root,p),channel+' '+p);
            const manifest={schema:1,kind:'isolated-rehearsal',publishAllowed:false,origin,channel,sourceCommit,
                releaseId:channel+'-'+sequence+'-'+sourceCommit,sequence,workspaceSchema:1,readableWorkspaceSchemas:[1],files:metadata(root,paths)};
            writeFileSync(join(root,'candidate-release.json'),JSON.stringify(signManifest(manifest,priv)));
        }
        const sourceHash=sha256(readFileSync(join(stableRoot,'index.html')));
        const receipt=prepareDevicePairKit(args);
        assert.equal(receipt.distinctSources,true);assert.equal(receipt.publishAllowed,false);
        assert.deepEqual(verifyDevicePairKit(verifyArgs),receipt);
        assert.equal(readFileSync(join(out,'public.pem'),'utf8'),pub);
        assert.throws(()=>prepareDevicePairKit(args),/EEXIST/);
        assert.throws(()=>prepareDevicePairKit({...args,out:join(repo,'bad')}),/PAIR_NEW_OUTPUT_OUTSIDE_SOURCE_REQUIRED/);
        assert.throws(()=>prepareDevicePairKit({...args,out:join(stableRoot,'bad')}),/PAIR_NEW_OUTPUT_OUTSIDE_SOURCE_REQUIRED/);
        const wrong=generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'});
        assert.throws(()=>verifyDevicePairKit({...verifyArgs,publicKey:wrong}),/PAIR_PINNED_KEY_CONFLICT/);
        assert.throws(()=>verifyDevicePairKit({...verifyArgs,candidateCommit:stableCommit}),/RELEASE_SCOPE_MISMATCH/);
        assert.throws(()=>verifyDevicePairKit({...verifyArgs,origin:'http://127.0.0.1:4174'}),/RELEASE_SCOPE_MISMATCH/);
        const file=join(out,'experimental','index.html'),bytes=readFileSync(file);
        writeFileSync(file,'tampered');assert.throws(()=>verifyDevicePairKit(verifyArgs),/RELEASE_ASSET_INTEGRITY_CONFLICT/);
        writeFileSync(file,bytes);
        const record=join(out,'pair.json'),original=readFileSync(record);
        writeFileSync(record,JSON.stringify({...receipt,publishAllowed:true}));
        assert.throws(()=>verifyDevicePairKit(verifyArgs),/PAIR_RECEIPT_CONFLICT/);writeFileSync(record,original);
        const extra=join(out,'unexpected.pem');writeFileSync(extra,'not a key');
        assert.throws(()=>verifyDevicePairKit(verifyArgs),/PAIR_EXTRA_OR_MISSING_ENTRY/);rmSync(extra);
        const publicFile=join(out,'public.pem');rmSync(publicFile);symlinkSync(record,publicFile);
        assert.throws(()=>verifyDevicePairKit(verifyArgs),/PAIR_REGULAR_FILE_REQUIRED/);
        rmSync(publicFile);writeFileSync(publicFile,pub);
        assert.deepEqual(verifyDevicePairKit(verifyArgs),receipt);
        assert.equal(sha256(readFileSync(join(stableRoot,'index.html'))),sourceHash);
        console.log('IRON_USB_PAIR_KIT_SCOPE',JSON.stringify({distinctSources:true,exact:true,externalKey:true,
            existingOutputRefused:true,sourceOutputRefused:true,wrongKeyRefused:true,wrongSourceRefused:true,
            wrongOriginRefused:true,tamperedAssetRefused:true,tamperedReceiptRefused:true,extraRefused:true,
            linkedKeyRefused:true,sourceUnchanged:true,published:false,physicalDevice:false}));
    }finally{rmSync(base,{recursive:true,force:true});}
});
