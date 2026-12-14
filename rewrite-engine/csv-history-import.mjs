import {reservedRemovedWorkoutIds} from './finished-workout-removal-journal.mjs';
import {fingerprint,validateWorkspace} from './plan-operations.mjs';
import {dayNumber} from './training-calendar.mjs';

// Only the app's own exported set schema is supported. The CSV deliberately
// lacks equipment identities, original events and exact prescription intent.
// Imported sets are separate reference history, NEVER coaching receipts.
const HEADER=['date','workout','program','exercise','set','kind','status','load','unit','reps','rir','rpe_source'];
const MAX_BYTES=8*1024*1024,MAX_ROWS=50000,MAX_BATCHES=100;
const fail=(reason,detail=null)=>({status:'csv_history_unresolved',reason,detail});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const label=(s,n)=>typeof s==='string'&&s.length>0&&s.length<=n&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s);
function parse(text){
    if(typeof text!=='string'||text.length>MAX_BYTES||new TextEncoder().encode(text).length>MAX_BYTES)throw Error('CSV_SIZE_LIMIT');
    if(text.charCodeAt(0)===0xfeff)text=text.slice(1);
    const rows=[];let row=[],field='',quoted=false,closed=false;
    const push=()=>{row.push(field);field='';closed=false;if(row.length>HEADER.length)throw Error('CSV_COLUMN_COUNT');};
    const line=()=>{push();if(row.length!==HEADER.length)throw Error('CSV_COLUMN_COUNT');rows.push(row);row=[];
        if(rows.length>MAX_ROWS+1)throw Error('CSV_ROW_LIMIT');};
    for(let i=0;i<text.length;i++){
        const c=text[i];
        if(quoted){
            if(c==='"'&&text[i+1]==='"'){field+='"';i++;}
            else if(c==='"'){quoted=false;closed=true;}
            else field+=c;
        }else if(c===',')push();
        else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;line();}
        else if(c==='"'&&!field.length&&!closed)quoted=true;
        else {if(closed||c==='"')throw Error('CSV_INVALID_QUOTING');field+=c;}
        if(field.length>2000)throw Error('CSV_FIELD_LIMIT');
    }
    if(quoted)throw Error('CSV_INVALID_QUOTING');
    if(row.length||field.length||closed)line();
    if(!same(rows.shift(),HEADER)||!rows.length)throw Error('CSV_EXPORT_HEADER_REQUIRED');
    return rows;
}
function numeric(s,min,max,integer=false){
    if(s==='')return null;
    if(!/^\d+(?:\.\d+)?$/.test(s))throw Error('CSV_INVALID_NUMBER');
    const v=Number(s);if(!Number.isFinite(v)||v<min||v>max||integer&&!Number.isSafeInteger(v))throw Error('CSV_INVALID_NUMBER');
    return v;
}
function validRow(r){
    return !!r&&Object.keys(r).sort().join(',')==='date,exercise,kind,load,program,reps,rir,rirSource,set,status,unit,workout'&&
        typeof r.date==='string'&&dayNumber(r.date)!==null&&label(r.workout,160)&&label(r.program,300)&&label(r.exercise,300)&&
        Number.isSafeInteger(r.set)&&r.set>=1&&r.set<=1000&&['working','warmup','extension'].includes(r.kind)&&
        ['performed','skipped'].includes(r.status)&&['lb','kg'].includes(r.unit)&&
        (r.status==='performed'?Number.isFinite(r.load)&&r.load>=0&&r.load<=100000&&Number.isSafeInteger(r.reps)&&r.reps>=1&&r.reps<=1000:
            r.load===null&&r.reps===null&&r.rir===null&&r.rirSource===null)&&
        (r.rir===null||Number.isSafeInteger(r.rir)&&r.rir>=0&&r.rir<=10)&&
        (r.rirSource===null||label(r.rirSource,80));
}
const canonicalOrder=(a,b)=>a.exercise<b.exercise?-1:a.exercise>b.exercise?1:a.set-b.set;
function grouped(rows){
    const by=new Map(),positions=new Set();
    for(const r of rows){
        if(!validRow(r))throw Error('CSV_INVALID_SET');
        const key=JSON.stringify([r.workout,r.exercise,r.set]);
        if(positions.has(key))throw Error('CSV_AMBIGUOUS_SET_POSITION');
        positions.add(key);
        const group=by.get(r.workout)??[];
        if(group.length&&(group[0].date!==r.date||group[0].program!==r.program))throw Error('CSV_WORKOUT_METADATA_CONFLICT');
        group.push(r);by.set(r.workout,group);
    }
    for(const rs of by.values())rs.sort(canonicalOrder);
    return by;
}
function normalize(text){
    const rows=parse(text).map(a=>({date:a[0],workout:a[1],program:a[2],exercise:a[3],set:numeric(a[4],1,1000,true),
        kind:a[5],status:a[6],load:numeric(a[7],0,100000),unit:a[8],reps:numeric(a[9],1,1000,true),
        rir:numeric(a[10],0,10,true),rirSource:a[11]||null}));
    return [...grouped(rows)].sort(([a],[b])=>a<b?-1:a>b?1:0).flatMap(([,rs])=>rs);
}
export async function verifyCsvHistoryImports(w){
    try{
        const batches=w?.csvHistoryImports??[];
        if(!Array.isArray(batches)||batches.length>MAX_BATCHES)return false;
        const seen=new Set(),ids=new Set();let count=0;
        for(const b of batches){
            if(!b||Object.keys(b).sort().join(',')!=='importedAtRevision,integrityFingerprint,policyVersion,rows,sourceFingerprint'||
                b.policyVersion!=='csv-reference-history-v1'||!Number.isSafeInteger(b.importedAtRevision)||b.importedAtRevision<1||
                b.importedAtRevision>w.revision||!Array.isArray(b.rows)||!b.rows.length||! /^[a-f0-9]{64}$/.test(b.sourceFingerprint)||
                ! /^[a-f0-9]{64}$/.test(b.integrityFingerprint)||ids.has(b.integrityFingerprint))return false;
            const {integrityFingerprint,...body}=b;
            if(await fingerprint(body)!==integrityFingerprint)return false;
            ids.add(integrityFingerprint);count+=b.rows.length;if(count>MAX_ROWS)return false;
            for(const [id] of grouped(b.rows)){if(seen.has(id))return false;seen.add(id);}
        }
        return true;
    }catch{return false;}
}
export async function reviewCsvHistoryImport(w,{workspaceRevision,csv}={}){
    try{
        if(w?.revision!==workspaceRevision||!validateWorkspace(w)||w.activeWorkout)return fail('CSV_IMPORT_VIEW_STALE_OR_ACTIVE');
        if(!await verifyCsvHistoryImports(w))return fail('CSV_REFERENCE_HISTORY_INTEGRITY_REQUIRED');
        const incoming=normalize(csv),groups=grouped(incoming),existing=grouped((w.csvHistoryImports??[]).flatMap(b=>b.rows));
        const native=new Set([...reservedRemovedWorkoutIds(w),...(w.finishedWorkouts??[]).map(x=>x.workoutId),...(w.coachingReceipts??[]).map(x=>x.workoutId)]);
        const added=[];let existingWorkouts=0,existingRows=0;
        for(const [id,rows] of groups){
            if(native.has(id)){existingWorkouts++;existingRows+=rows.length;continue;}
            if(existing.has(id)){
                if(!same(existing.get(id),rows))return fail('CSV_IMPORTED_WORKOUT_CONFLICT');
                existingWorkouts++;existingRows+=rows.length;continue;
            }
            added.push(...rows);
        }
        if(added.length&&(existing.size>=MAX_ROWS||(w.csvHistoryImports??[]).length>=MAX_BATCHES||
            (w.csvHistoryImports??[]).reduce((n,b)=>n+b.rows.length,0)+added.length>MAX_ROWS))return fail('CSV_REFERENCE_HISTORY_LIMIT');
        const body={policyVersion:'csv-reference-history-v1',importedAtRevision:workspaceRevision+1,sourceFingerprint:await fingerprint(csv),rows:added};
        const proposal={policyVersion:body.policyVersion,workspaceRevision,workspaceFingerprint:await fingerprint(w),sourceFingerprint:body.sourceFingerprint,
            additionFingerprint:await fingerprint(body),summary:{incomingRows:incoming.length,incomingWorkouts:groups.size,
                newRows:added.length,newWorkouts:groups.size-existingWorkouts,existingRows,existingWorkouts},
            referenceOnly:true,mayAutoApply:false,mayAffectCoaching:false};
        return {status:added.length?'csv_history_import_review':'csv_history_import_unchanged',proposal,
            approvalFingerprint:await fingerprint(proposal),sample:structuredClone(added.slice(0,20))};
    }catch(e){return fail(e?.message??'CSV_IMPORT_INVALID');}
}
export async function commitCsvHistoryImport(store,{request,review,approval}={}){
    try{
        const w=await store.read(),fresh=await reviewCsvHistoryImport(w,request);
        if(fresh.status!=='csv_history_import_review')return fresh;
        if(approval?.accepted!==true||approval.fingerprint!==fresh.approvalFingerprint||
            review?.approvalFingerprint!==fresh.approvalFingerprint||await fingerprint(review.proposal)!==fresh.approvalFingerprint)
            return fail('EXACT_CSV_IMPORT_APPROVAL_REQUIRED');
        const incoming=normalize(request.csv),native=new Set([...reservedRemovedWorkoutIds(w),...(w.finishedWorkouts??[]).map(x=>x.workoutId),...(w.coachingReceipts??[]).map(x=>x.workoutId)]),
            existing=new Set((w.csvHistoryImports??[]).flatMap(b=>b.rows.map(r=>r.workout)));
        const body={policyVersion:'csv-reference-history-v1',importedAtRevision:w.revision+1,sourceFingerprint:fresh.proposal.sourceFingerprint,
            rows:incoming.filter(r=>!native.has(r.workout)&&!existing.has(r.workout))};
        const integrityFingerprint=await fingerprint(body);
        if(integrityFingerprint!==fresh.proposal.additionFingerprint)return fail('CSV_IMPORT_REVIEW_CHANGED');
        const next={...structuredClone(w),revision:w.revision+1,csvHistoryImports:[...(w.csvHistoryImports??[]),{...body,integrityFingerprint}]};
        if(!await verifyCsvHistoryImports(next))return fail('CSV_REFERENCE_HISTORY_INTEGRITY_REQUIRED');
        if(!await store.compareAndSwap({revision:w.revision,fingerprint:fresh.proposal.workspaceFingerprint},next))return fail('CSV_IMPORT_WORKSPACE_CHANGED');
        return {status:'csv_history_import_committed',workspaceRevision:next.revision,summary:fresh.proposal.summary,referenceOnly:true};
    }catch{return fail('CSV_IMPORT_PERSISTENCE_RESULT_UNKNOWN');}
}
export async function readCsvHistoryImports(w,{workspaceRevision,offset=0,limit=50}={}){
    if(w?.revision!==workspaceRevision||!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>100)
        return fail('CSV_HISTORY_VIEW_STALE_OR_INVALID');
    if(!await verifyCsvHistoryImports(w))return fail('CSV_REFERENCE_HISTORY_INTEGRITY_REQUIRED');
    const rows=(w.csvHistoryImports??[]).flatMap(b=>b.rows);
    return {status:'csv_reference_history_ready',workspaceRevision,rows:structuredClone(rows.slice(offset,offset+limit)),
        total:rows.length,workouts:new Set(rows.map(r=>r.workout)).size,offset,limit,hasMore:offset+limit<rows.length,referenceOnly:true};
}
