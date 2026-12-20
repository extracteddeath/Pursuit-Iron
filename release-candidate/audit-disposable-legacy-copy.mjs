// Read-only preflight of explicitly supplied disposable legacy raw snapshots.
// No browser-profile access, migration, source modification or upload.
// Never print program names, IDs, workout rows, notes or raw storage bytes.
import {createHash} from 'node:crypto';
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {execFileSync} from 'node:child_process';
// Load the legacy runtime only after digest and copy-scope validation.

const [storePath,storeDigest,livePath,liveDigest]=process.argv.slice(2);
const hex=x=>/^[a-f0-9]{64}$/.test(x??'');
const digest=b=>createHash('sha256').update(b).digest('hex');
function checked(path,expected,repo){
    if(!path||!hex(expected))throw Error('EXACT_APPROVED_COPY_DIGEST_REQUIRED');
    const absolute=resolve(path),canonical=realpathSync(absolute),rel=relative(repo,canonical);
    if(absolute!==canonical||!rel.startsWith('../')||!lstatSync(canonical).isFile())
        throw Error('DISPOSABLE_COPY_OUTSIDE_REPOSITORY_REQUIRED');
    if(lstatSync(canonical).size>128*1024*1024)throw Error('COPY_SIZE_LIMIT');
    const bytes=readFileSync(canonical);
    if(bytes.length>128*1024*1024)throw Error('COPY_SIZE_LIMIT');
    if(digest(bytes)!==expected)throw Error('APPROVED_COPY_DIGEST_MISMATCH');
    return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
try{
    const repo=realpathSync(execFileSync('git',['rev-parse','--show-toplevel'],{encoding:'utf8'}).trim());
    if(livePath!=='--no-live'&&!hex(liveDigest))throw Error('EXACT_LIVE_COPY_OR_EXPLICIT_ABSENCE_REQUIRED');
    if(livePath==='--no-live'&&liveDigest!==undefined)throw Error('AMBIGUOUS_LIVE_COPY');
    const store=checked(storePath,storeDigest,repo),live=livePath==='--no-live'?null:checked(livePath,liveDigest,repo);
    const storage=Object.freeze({getItem:key=>key==='wpb:v1'?store:key==='wpb:live'?live:null});
    const ownership=Object.freeze({require(){},writable:()=>true});
    const {reviewLegacyLibraryInventory,verifyLegacyLibraryInventory}=await import('../rewrite-engine/legacy-app-source.mjs');
    const review=await reviewLegacyLibraryInventory(storage,{ownership});
    if(review.status!=='legacy_library_inventory_ready')throw Error('LEGACY_INVENTORY_UNRESOLVED');
    if((await verifyLegacyLibraryInventory(storage,review,{ownership})).status!=='legacy_library_inventory_verified')
        throw Error('LEGACY_COPY_REPLAY_FAILED');
    const p=review.packet;
    const blockers={};
    for(const b of p.blockers)blockers[b.reason]=(blockers[b.reason]??0)+1;
    const sources={program:0,cycle:0};
    for(const source of p.sources)sources[source.kind]++;
    console.log(JSON.stringify({status:'disposable_legacy_copy_reviewed',sourceFingerprint:p.rawFingerprint,
        inventoryFingerprint:review.inventoryFingerprint,sourceCounts:sources,history:p.history,
        draftCount:p.drafts.length,customExerciseCount:p.customExerciseCount,gymCount:p.gymCount,
        blockerCounts:blockers,liveSnapshotSupplied:live!==null,activationBlocked:true,mayWrite:false},null,2));
}catch(error){
    // Error details may contain legacy values; never print them.
    const safe=new Set(['EXACT_APPROVED_COPY_DIGEST_REQUIRED','DISPOSABLE_COPY_OUTSIDE_REPOSITORY_REQUIRED',
        'COPY_SIZE_LIMIT','APPROVED_COPY_DIGEST_MISMATCH','EXACT_LIVE_COPY_OR_EXPLICIT_ABSENCE_REQUIRED',
        'AMBIGUOUS_LIVE_COPY','LEGACY_INVENTORY_UNRESOLVED','LEGACY_COPY_REPLAY_FAILED']);
    console.error(JSON.stringify({status:'disposable_legacy_copy_refused',reason:safe.has(error.message)?error.message:'COPY_REVIEW_FAILED',mayWrite:false}));
    process.exitCode=1;
}
