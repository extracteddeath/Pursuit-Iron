// Workstation-only assembly of a portable, loopback-only beta directory.
 // Exact Git sources, ephemeral rehearsal signer, separate public trust key.
 // No network fetch, publishing, ADB access or production profile access.
import {execFileSync} from 'node:child_process';
import {generateKeyPairSync} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,realpathSync,rmSync,copyFileSync} from 'node:fs';
import {resolve,dirname,basename,join,relative,isAbsolute} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {prepareDevicePairKit,verifyDevicePairKit} from './device-pair-kit.mjs';
const [outArg,keyArg,origin,stableCommit,candidateCommit,...extra]=process.argv.slice(2);
const exact=x=>/^[a-f0-9]{40}$/.test(x??'');
if(!outArg||!keyArg||!origin||!exact(stableCommit)||!exact(candidateCommit)||stableCommit===candidateCommit||extra.length>1||extra.length===1&&extra[0]!=='--definitive-ui')
    throw Error('USAGE: build-portable-beta.mjs NEW_OUTPUT NEW_EXTERNAL_PUBLIC_KEY LOOPBACK_ORIGIN STABLE_COMMIT CANDIDATE_COMMIT [--definitive-ui]');
const definitive=extra[0]==='--definitive-ui';
const u=new URL(origin);
if(u.origin!==origin||u.hostname!=='127.0.0.1'||u.protocol!=='http:'||Number(u.port)<1024)
    throw Error('BETA_LOOPBACK_ORIGIN_REQUIRED');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const repo=realpathSync(git('rev-parse','--show-toplevel'));
const output=join(realpathSync(dirname(resolve(outArg))),basename(resolve(outArg)));
const externalKey=join(realpathSync(dirname(resolve(keyArg))),basename(resolve(keyArg)));
const outside=(parent,child)=>{const r=relative(parent,child);return r==='..'||r.startsWith('../')||r.startsWith('..\\')||isAbsolute(r);};
if(!outside(repo,output)||!outside(repo,externalKey)||!outside(output,externalKey)||output===externalKey)
    throw Error('BETA_NEW_OUTPUT_AND_EXTERNAL_KEY_OUTSIDE_CHECKOUT_REQUIRED');
for(const sha of [stableCommit,candidateCommit])if(git('rev-parse',sha+'^{commit}')!==sha)throw Error('EXACT_LOCAL_COMMIT_REQUIRED');
git('merge-base','--is-ancestor',stableCommit,candidateCommit);
const temp=mkdtempSync(join(tmpdir(),'iron-portable-beta-'));
const worktrees=[],publicKeyPath=join(temp,'public.pem'),privateKeyPath=join(temp,'private.pem');
let ownedOutput=false,ownedKey=false;
try{
    const keys=generateKeyPairSync('ed25519');
    const publicKey=keys.publicKey.export({type:'spki',format:'pem'});
    writeFileSync(privateKeyPath,keys.privateKey.export({type:'pkcs8',format:'pem'}),{flag:'wx',mode:0o600});
    writeFileSync(publicKeyPath,publicKey,{flag:'wx',mode:0o600});
    for(const [name,sha,seq] of [['stable',stableCommit,1],['experimental',candidateCommit,2]]){
        const tree=join(temp,name+'-source');git('worktree','add','--detach',tree,sha);worktrees.push(tree);
        execFileSync(process.execPath,['release-candidate/build-isolated.mjs',join(temp,name),origin,name,privateKeyPath,publicKeyPath,String(seq)],
            {cwd:tree,stdio:'inherit',env:{...process.env,IRON_ISOLATED_DEFINITIVE_UI:definitive&&name==='experimental'?'1':'0'}});
    }
    if(definitive){
        const signed=JSON.parse(JSON.parse(readFileSync(join(temp,'experimental','candidate-release.json'),'utf8')).payload);
        if(!signed.files['ui-next/mount.mjs']||!signed.files['ui-next/boards/Data.js']||!signed.files['ui-next/fonts/roboto-flex.css'])
            throw Error('DEFINITIVE_PORTABLE_INVENTORY_REQUIRED');
    }
    rmSync(privateKeyPath);
    mkdirSync(output,{mode:0o700});ownedOutput=true;
    const args={publicKey,origin,stableCommit,candidateCommit};
    const receipt=prepareDevicePairKit({out:join(output,'kit'),stableRoot:join(temp,'stable'),candidateRoot:join(temp,'experimental'),repositoryRoot:repo,...args});
    const toolDir=join(output,'tools');mkdirSync(toolDir,{mode:0o700});
    const here=dirname(fileURLToPath(import.meta.url));
    for(const name of ['device-pair-kit.mjs','device-pilot-preflight.mjs','serve-device-rehearsal.mjs','package-integrity.mjs','router-provision.mjs','document-router-rehearsal.mjs'])
        copyFileSync(join(here,name),join(toolDir,name));
    writeFileSync(join(output,'START-HERE.txt'),[
        'Pursuit Iron — isolated portable beta rehearsal',
        'Requires Node.js 22+. Android needs a workstation and separately authorized USB debugging.',
        'No production release, production data or automatic installation. Synthetic training only.',
        'External public key must be retained independently of this folder. Do not trust the included key alone.',
        'Interface: '+(definitive?'experimental definitive UI, stable classic':'classic rewrite'),
        'Origin: '+origin,'Stable: '+stableCommit,'Experimental: '+candidateCommit,
        'From this folder, verify before serving:',
        'node tools/device-pair-kit.mjs verify kit EXTERNAL_PUBLIC_KEY '+origin+' '+stableCommit+' '+candidateCommit,
        'For an authorized USB-connected device, run preflight:',
        'node tools/device-pilot-preflight.mjs kit EXTERNAL_PUBLIC_KEY '+origin+' '+stableCommit+' '+candidateCommit+' DEVICE_SERIAL',
        'Confirm separate disposable browser profile and unused origin before installing or adding any ADB mapping.',
        'For a fresh disposable profile, serve the experimental app directly:',
        'node tools/serve-device-rehearsal.mjs kit/experimental EXTERNAL_PUBLIC_KEY '+origin+' experimental '+candidateCommit,
        'For reviewed upgrade rehearsal, use a separate fresh disposable profile:',
        'node tools/serve-device-rehearsal.mjs kit/stable EXTERNAL_PUBLIC_KEY '+origin+' stable '+stableCommit+' kit/experimental '+candidateCommit,
        'Do not switch direct and paired servers on an existing browser origin/profile. Do not clear or migrate live app storage. This is not a production APK or physical-device certification.'
    ].join('\n')+'\n',{flag:'wx',mode:0o600});
    verifyDevicePairKit({root:join(output,'kit'),...args});
    writeFileSync(externalKey,publicKey,{flag:'wx',mode:0o600});ownedKey=true;
    console.log('IRON_PORTABLE_BETA_LOCAL',JSON.stringify({output,externalKey,receipt,definitiveUi:definitive,productionChanged:false,published:false,physicalDevice:false}));
}catch(error){
    if(ownedOutput)rmSync(output,{recursive:true,force:true});
    if(ownedKey)rmSync(externalKey,{force:true});
    throw error;
}finally{
    for(const tree of worktrees.reverse())try{git('worktree','remove',tree);}catch{console.error('Manual cleanup needed for temporary worktree: '+tree);}
    rmSync(temp,{recursive:true,force:true});
}
