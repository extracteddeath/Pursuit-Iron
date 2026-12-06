// Verification-only static package. No live deployment, storage access, or
// experimental execution. A trusted CI digest must be obtained separately
// from the package before serving it on an isolated rehearsal origin.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';

const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const hashOk=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const revisionOk=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
const fail=m=>{throw Error(m);};
const safe=p=>typeof p==='string'&&p.length>0&&p.length<=300&&
    p.split('/').every(s=>/^[A-Za-z0-9_.-]+$/.test(s)&&s!=='.'&&s!=='..');
const json=(root,p)=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
function read(root,p){
    if(!safe(p))fail('UNSAFE_PACKAGE_PATH: '+p);
    let current=root;
    for(const part of p.split('/')){
        current=path.join(current,part);
        if(fs.lstatSync(current).isSymbolicLink())fail('PACKAGE_SYMLINK: '+p);
    }
    if(!fs.lstatSync(current).isFile())fail('PACKAGE_FILE_REQUIRED: '+p);
    return fs.readFileSync(current);
}
function inventory(root){
    const m=JSON.parse(read(root,'RELEASE_MANIFEST.json'));
    const sw=read(root,'sw.js').toString('utf8');
    const match=sw.match(/const SHELL=\[(.*?)\];/s);
    if(!match)fail('OFFLINE_SHELL_REQUIRED');
    const entries=JSON.parse('['+match[1]+']');
    if(!Array.isArray(entries)||entries.some(p=>typeof p!=='string'||!p.startsWith('./')||!safe(p.slice(2)))||
        new Set(entries).size!==entries.length)fail('INVALID_OFFLINE_INVENTORY');
    const offline=entries.map(p=>p.slice(2)).sort();
    const files=[...new Set([...offline,'sw.js','RELEASE_MANIFEST.json',...Object.keys(m.runtimeFiles??{}),
        ...Object.keys(m.uiFiles??{})])].sort();
    if(files.some(p=>!safe(p))||!hashOk(m.runtimeAggregate)||!Number.isSafeInteger(m.build)||m.build<1)
        fail('INVALID_RELEASE_METADATA');
    for(const [p,expected] of [...Object.entries(m.runtimeFiles??{}),...Object.entries(m.uiFiles??{})]){
        if(!hashOk(expected)||sha(read(root,p))!==expected)fail('RELEASE_FILE_HASH_MISMATCH: '+p);
    }
    const runtime=Object.keys(m.runtimeFiles??{}).sort();
    if(!runtime.length||runtime.some(p=>!offline.includes(p))||
        sha(runtime.map(p=>p+':'+m.runtimeFiles[p]+'\n').join(''))!==m.runtimeAggregate)
        fail('RUNTIME_AGGREGATE_OR_OFFLINE_COVERAGE_MISMATCH');
    const shell=sha(offline.map(p=>'./'+p+':'+sha(read(root,p))+'\n').join('')).slice(0,16);
    if(typeof m.cache!=='string'||!m.cache.endsWith('-r'+shell))fail('OFFLINE_SHELL_HASH_MISMATCH');
    return {m,files,offline};
}
function list(root,dir=''){
    const result=[];
    for(const entry of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){
        const p=dir?dir+'/'+entry.name:entry.name;
        if(!safe(p)||entry.isSymbolicLink())fail('UNEXPECTED_PACKAGE_ENTRY: '+p);
        if(entry.isDirectory())result.push(...list(root,p));
        else if(entry.isFile())result.push(p);
        else fail('UNEXPECTED_PACKAGE_ENTRY: '+p);
    }
    return result.sort();
}
function verify(dir,expectedDigest,expectedRevision){
    if(!hashOk(expectedDigest)||!revisionOk(expectedRevision))fail('TRUSTED_PACKAGE_DIGEST_AND_REVISION_REQUIRED');
    const bytes=read(dir,'package.json');
    if(sha(bytes)!==expectedDigest)fail('PACKAGE_DESCRIPTOR_HASH_MISMATCH');
    const p=JSON.parse(bytes);
    if(p.schemaVersion!==1||p.purpose!=='isolated-rehearsal-only'||p.sourceRevision!==expectedRevision||
        p.mayActivate!==false||p.mayWriteStable!==false||!Array.isArray(p.files))fail('PACKAGE_IDENTITY_MISMATCH');
    const site=path.join(dir,'site');
    const {m,files,offline}=inventory(site);
    if(p.build!==m.build||p.runtimeAggregate!==m.runtimeAggregate||p.offlineCache!==m.cache||
        p.offlineEntries!==offline.length||JSON.stringify(p.files.map(x=>x.path))!==JSON.stringify(files)||
        JSON.stringify(list(site))!==JSON.stringify(files)||
        JSON.stringify(list(dir))!==JSON.stringify(['package.json',...files.map(f=>'site/'+f)].sort()))
        fail('PACKAGE_INVENTORY_MISMATCH');
    for(const f of p.files){
        const content=read(site,f.path);
        if(content.length!==f.bytes||!hashOk(f.sha256)||sha(content)!==f.sha256)
            fail('PACKAGE_ASSET_HASH_MISMATCH: '+f.path);
    }
    return {sourceRevision:p.sourceRevision,build:p.build,packageDigest:expectedDigest,
        runtimeAggregate:p.runtimeAggregate,files:files.length,offlineEntries:offline.length,
        mayActivate:false,mayWriteStable:false};
}
const [mode,out,expectedDigest,expectedRevision]=process.argv.slice(2);
if(!out)fail('PACKAGE_DIRECTORY_REQUIRED');
const dir=path.resolve(out);
if(mode==='create'){
    const root=process.cwd(),revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
    if(!revisionOk(revision)||process.env.GITHUB_SHA&&process.env.GITHUB_SHA!==revision)fail('SOURCE_REVISION_MISMATCH');
    // Output must be outside the checkout and absent before creation.
    if(dir===root||dir.startsWith(root+path.sep)||fs.existsSync(dir))fail('NEW_EXTERNAL_PACKAGE_DIRECTORY_REQUIRED');
    const {m,files,offline}=inventory(root);
    fs.mkdirSync(dir,{recursive:false});
    const entries=files.map(p=>{
        const bytes=read(root,p),target=path.join(dir,'site',p);
        fs.mkdirSync(path.dirname(target),{recursive:true});
        fs.writeFileSync(target,bytes,{flag:'wx'});
        return {path:p,bytes:bytes.length,sha256:sha(bytes)};
    });
    const descriptor={schemaVersion:1,purpose:'isolated-rehearsal-only',sourceRevision:revision,
        build:m.build,runtimeAggregate:m.runtimeAggregate,offlineCache:m.cache,offlineEntries:offline.length,
        mayActivate:false,mayWriteStable:false,files:entries};
    const bytes=Buffer.from(JSON.stringify(descriptor,null,2)+'\n'),digest=sha(bytes);
    fs.writeFileSync(path.join(dir,'package.json'),bytes,{flag:'wx'});
    const verified=verify(dir,digest,revision);
    console.log('ENGINE_REHEARSAL_PACKAGE '+JSON.stringify(verified));
    if(process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'digest='+digest+'\nrevision='+revision+'\n');
}else if(mode==='verify'){
    console.log('ENGINE_REHEARSAL_PACKAGE_VERIFIED '+JSON.stringify(verify(dir,expectedDigest,expectedRevision)));
}else fail('USE_CREATE_OR_VERIFY');
