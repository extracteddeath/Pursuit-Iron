// Local-only portable Android rehearsal pair. No signer, upload, ADB,
// network listener, personal data or production authority.
import {createPublicKey} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,lstatSync,readdirSync,realpathSync,rmSync} from 'node:fs';
import {resolve,dirname,basename,relative,join,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifyPackage,sha256} from './package-integrity.mjs';
import {provisionTrustedRouter} from './router-provision.mjs';
const exactCommit=x=>/^[a-f0-9]{40}$/.test(x??'');
const outside=(parent,child)=>{const r=relative(parent,child);return r==='..'||r.startsWith('../')||r.startsWith('..\\')||isAbsolute(r);};
function scope({origin,stableCommit,candidateCommit,publicKey}){
    const u=new URL(origin);
    if(u.origin!==origin||u.protocol!=='http:'||u.hostname!=='127.0.0.1'||!u.port||
        !exactCommit(stableCommit)||!exactCommit(candidateCommit))throw Error('EXACT_LOCAL_PAIR_SCOPE_REQUIRED');
    const key=createPublicKey(publicKey);
    if(key.asymmetricKeyType!=='ed25519')throw Error('PAIR_PUBLIC_KEY_REQUIRED');
    return {pem:key.export({type:'spki',format:'pem'}),keyDigest:sha256(key.export({type:'spki',format:'der'}))};
}
function describe({stableRoot,candidateRoot,publicKey,origin,stableCommit,candidateCommit}){
    const {pem,keyDigest}=scope({origin,stableCommit,candidateCommit,publicKey});
    const stable=verifyPackage(stableRoot,pem,{origin,channel:'stable',sourceCommit:stableCommit});
    const candidate=verifyPackage(candidateRoot,pem,{origin,channel:'experimental',sourceCommit:candidateCommit});
    const provision=provisionTrustedRouter({incumbentRoot:stableRoot,candidateRoot,publicKey:pem,origin,
        incumbentSourceCommit:stableCommit,candidateSourceCommit:candidateCommit});
    const entry=(m,root)=>({sourceCommit:m.sourceCommit,releaseId:m.releaseId,
        manifestDigest:sha256(JSON.parse(readFileSync(join(root,'candidate-release.json'),'utf8')).payload),
        files:Object.keys(m.files).length,bytes:Object.values(m.files).reduce((n,f)=>n+f.bytes,0)});
    return {schema:1,kind:'isolated-usb-pair-kit',origin,publicKeySha256:keyDigest,
        stable:entry(stable,stableRoot),experimental:entry(candidate,candidateRoot),
        distinctSources:stableCommit!==candidateCommit,operatorApproval:provision.approval,
        localOnly:true,publishAllowed:false,physicalDevice:false};
}
function regular(path){
    const st=lstatSync(path);if(!st.isFile()||st.isSymbolicLink())throw Error('PAIR_REGULAR_FILE_REQUIRED');
    return readFileSync(path);
}
export function verifyDevicePairKit({root,publicKey,origin,stableCommit,candidateCommit}){
    if(!lstatSync(root).isDirectory()||lstatSync(root).isSymbolicLink())throw Error('PAIR_ROOT_REQUIRED');
    if(JSON.stringify(readdirSync(root).sort())!==JSON.stringify(['experimental','pair.json','public.pem','stable']))
        throw Error('PAIR_EXTRA_OR_MISSING_ENTRY');
    const {pem}=scope({origin,stableCommit,candidateCommit,publicKey});
    if(!regular(join(root,'public.pem')).equals(Buffer.from(pem)))throw Error('PAIR_PINNED_KEY_CONFLICT');
    const receipt=describe({stableRoot:join(root,'stable'),candidateRoot:join(root,'experimental'),
        publicKey:pem,origin,stableCommit,candidateCommit});
    if(JSON.stringify(JSON.parse(regular(join(root,'pair.json')).toString('utf8')))!==JSON.stringify(receipt))
        throw Error('PAIR_RECEIPT_CONFLICT');
    return receipt;
}
export function prepareDevicePairKit({out,stableRoot,candidateRoot,publicKey,origin,stableCommit,candidateCommit,repositoryRoot}){
    const {pem}=scope({origin,stableCommit,candidateCommit,publicKey});
    const args={publicKey:pem,origin,stableCommit,candidateCommit};
    const receipt=describe({stableRoot,candidateRoot,...args});
    const destination=join(realpathSync(dirname(resolve(out))),basename(resolve(out)));
    if(!outside(realpathSync(repositoryRoot),destination)||
        !outside(realpathSync(stableRoot),destination)||!outside(realpathSync(candidateRoot),destination))
        throw Error('PAIR_NEW_OUTPUT_OUTSIDE_SOURCE_REQUIRED');
    mkdirSync(destination,{mode:0o700});
    try{
        for(const [name,source] of [['stable',stableRoot],['experimental',candidateRoot]]){
            const target=join(destination,name);mkdirSync(target,{mode:0o700});
            const manifest=verifyPackage(source,pem,{origin,channel:name,sourceCommit:name==='stable'?stableCommit:candidateCommit});
            for(const path of [...Object.keys(manifest.files),'candidate-release.json']){
                const file=join(target,path);
                mkdirSync(dirname(file),{recursive:true,mode:0o700});
                writeFileSync(file,regular(join(source,path)),{flag:'wx',mode:0o600});
            }
        }
        writeFileSync(join(destination,'public.pem'),pem,{flag:'wx',mode:0o600});
        writeFileSync(join(destination,'pair.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx',mode:0o600});
        return verifyDevicePairKit({root:destination,...args});
    }catch(error){rmSync(destination,{recursive:true,force:true});throw error;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
    const [mode,root,keyPath,origin,stableCommit,candidateCommit,stableRoot,candidateRoot,...extra]=process.argv.slice(2);
    if(!root||!keyPath||!origin||!stableCommit||!candidateCommit||extra.length||
        (mode==='prepare'?(!stableRoot||!candidateRoot):mode==='verify'?(stableRoot!==undefined||candidateRoot!==undefined):true))
        throw Error('USAGE: device-pair-kit.mjs prepare|verify KIT EXTERNAL_PUBLIC_KEY ORIGIN STABLE_COMMIT CANDIDATE_COMMIT [STABLE_PACKAGE CANDIDATE_PACKAGE]');
    const publicKey=regular(keyPath),args={publicKey,origin,stableCommit,candidateCommit};
    const result=mode==='prepare'?prepareDevicePairKit({out:root,stableRoot,candidateRoot,...args,
        repositoryRoot:execFileSync('git',['rev-parse','--show-toplevel'],{encoding:'utf8'}).trim()}):
        verifyDevicePairKit({root,...args});
    console.log('IRON_USB_PAIR_KIT',JSON.stringify(result));
}
