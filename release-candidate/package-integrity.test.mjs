import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPairSync} from 'node:crypto';
import {metadata,signManifest,verifyPackage} from './package-integrity.mjs';

test('workstation refuses malformed signed metadata and unsafe package roots before serving',()=>{
    const base=mkdtempSync(join(tmpdir(),'iron-package-scope-'));
    const root=join(base,'package');mkdirSync(root);
    const origin='http://127.0.0.1:4173',channel='stable',sourceCommit='a'.repeat(40);
    const {privateKey,publicKey}=generateKeyPairSync('ed25519');
    const priv=privateKey.export({type:'pkcs8',format:'pem'}),pub=publicKey.export({type:'spki',format:'pem'});
    const options={origin,channel,sourceCommit};
    const paths=['index.html','sw.js','manifest.webmanifest','candidate-bootstrap.mjs'];
    for(const p of paths)writeFileSync(join(root,p),'synthetic '+p);
    const manifest={schema:1,kind:'isolated-rehearsal',publishAllowed:false,origin,channel,sourceCommit,
        releaseId:channel+'-1-'+sourceCommit,sequence:1,workspaceSchema:1,readableWorkspaceSchemas:[1],files:metadata(root,paths)};
    const file=join(root,'candidate-release.json');
    const save=m=>writeFileSync(file,JSON.stringify(signManifest(m,priv)));
    try{
        save(manifest);assert.deepEqual(verifyPackage(root,pub,options),manifest);
        for(const patch of [{releaseId:'wrong'},{sequence:0},{sequence:1.5},{workspaceSchema:2},
            {readableWorkspaceSchemas:[]},{readableWorkspaceSchemas:[1,'2']},
            {files:{}},{files:{...manifest.files,'../outside':{sha256:'a'.repeat(64),bytes:1}}},
            {files:{...manifest.files,'index.html':{sha256:'bad',bytes:1}}}]){
            save({...manifest,...patch});
            assert.throws(()=>verifyPackage(root,pub,options),/RELEASE_METADATA_INVALID/);
        }
        save({...manifest,origin:'https://example.com'});
        assert.throws(()=>verifyPackage(root,pub,{...options,origin:'https://example.com'}),/LOCAL_REHEARSAL_ORIGIN_REQUIRED/);
        save(manifest);
        const alias=join(base,'alias');symlinkSync(root,alias,'dir');
        assert.throws(()=>verifyPackage(alias,pub,options),/RELEASE_ROOT_REFUSED/);
        const moved=join(base,'manifest.json');renameSync(file,moved);symlinkSync(moved,file);
        assert.throws(()=>verifyPackage(root,pub,options),/RELEASE_MANIFEST_FILE_REFUSED/);
        rmSync(file);renameSync(moved,file);
        assert.deepEqual(verifyPackage(root,pub,options),manifest);
        console.log('IRON_WORKSTATION_PACKAGE_SCOPE',JSON.stringify({exact:true,malformedSignedRefused:9,
            publicOriginRefused:true,linkedRootRefused:true,linkedManifestRefused:true,exactAfterRefusal:true}));
    }finally{rmSync(base,{recursive:true,force:true});}
});
