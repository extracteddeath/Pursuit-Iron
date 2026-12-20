import {reservedRemovedWorkoutIds} from './finished-workout-removal-journal.mjs';
import {fingerprint,validateWorkspace} from './plan-operations.mjs';
import {dayNumber} from './training-calendar.mjs';

// The app's own export schema and explicitly reviewed external mappings are
// supported. CSV lacks equipment identities, events and prescription intent.
// Imported sets are separate reference history, NEVER coaching receipts.
const HEADER=['date','workout','program','exercise','set','kind','status','load','unit','reps','rir','rpe_source'];
const MAX_BYTES=8*1024*1024,MAX_ROWS=50000,MAX_BATCHES=100;
const fail=(reason,detail=null)=>({status:'csv_history_unresolved',reason,detail});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const label=(s,n)=>typeof s==='string'&&s.length>0&&s.length<=n&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s);
function parseTable(text,maxColumns=HEADER.length){
    if(typeof text!=='string'||text.length>MAX_BYTES||new TextEncoder().encode(text).length>MAX_BYTES)throw Error('CSV_SIZE_LIMIT');
    if(text.charCodeAt(0)===0xfeff)text=text.slice(1);
    const rows=[];let row=[],field='',quoted=false,closed=false,width=null;
    const push=()=>{row.push(field);field='';closed=false;if(row.length>maxColumns)throw Error('CSV_COLUMN_COUNT');};
    const line=()=>{push();if(width===null)width=row.length;if(row.length!==width)throw Error('CSV_COLUMN_COUNT');rows.push(row);row=[];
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
    const columns=rows.shift();
    if(!columns||!rows.length)throw Error('CSV_EXPORT_HEADER_REQUIRED');
    return {columns,rows};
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
const sortRows=rows=>[...grouped(rows)].sort(([a],[b])=>a<b?-1:a>b?1:0).flatMap(([,rs])=>rs);
function normalize(text,mapping){
    if(mapping!==undefined)return normalizeMapped(text,mapping);
    const {columns,rows}=parseTable(text);
    if(!same(columns,HEADER))throw Error('CSV_EXPORT_HEADER_REQUIRED');
    return sortRows(rows.map(a=>({date:a[0],workout:a[1],program:a[2],exercise:a[3],set:numeric(a[4],1,1000,true),
        kind:a[5],status:a[6],load:numeric(a[7],0,100000),unit:a[8],reps:numeric(a[9],1,1000,true),
        rir:numeric(a[10],0,10,true),rirSource:a[11]||null})));
}

// External CSV import is deliberately a separate reviewed mapping contract.
// It preserves source workout/set positions and explicit display labels only;
// no association with a registered exercise/equipment or coaching authority.
const REQUIRED_MAPPED=['date','workout','exercise','set','load','reps'];
const DEFAULTABLE=['program','kind','status','unit'];
const MAPPED_FIELDS=[...REQUIRED_MAPPED,...DEFAULTABLE,'rir','rpe'];
const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
function mappedTable(text){
    const table=parseTable(text,64);
    if(table.columns.some(x=>!label(x,160)||!x.trim())||new Set(table.columns).size!==table.columns.length)
        throw Error('CSV_MAPPING_HEADER_AMBIGUOUS');
    return table;
}
export function inspectCsvHistoryMapping(csv,{exerciseColumn}={}){
    try{
        const {columns,rows}=mappedTable(csv);
        if(exerciseColumn!==undefined&&!columns.includes(exerciseColumn))return fail('CSV_MAPPING_COLUMN_UNKNOWN');
        const names=exerciseColumn===undefined?[]:[...new Set(rows.map(r=>r[columns.indexOf(exerciseColumn)]))];
        if(names.some(x=>!label(x,300)||!x.trim())||names.length>1000)return fail('CSV_MAPPING_EXERCISE_LIMIT');
        return {status:'csv_history_mapping_ready',columns:[...columns],rowCount:rows.length,exerciseLabels:names,
            referenceOnly:true,mayWrite:false,mayAffectCoaching:false};
    }catch(e){return fail(e?.message??'CSV_MAPPING_INVALID');}
}
function normalizeMapped(text,mapping){
    if(!plain(mapping)||Object.keys(mapping).sort().join(',')!=='columns,defaults,exerciseLabels,namespace'||
        !/^[a-zA-Z0-9_-]{1,40}$/.test(mapping.namespace??'')||!plain(mapping.columns)||!plain(mapping.defaults)||
        !Array.isArray(mapping.exerciseLabels)||mapping.exerciseLabels.length>1000)
        throw Error('CSV_MAPPING_INVALID');
    const {columns,rows}=mappedTable(text),col=mapping.columns,defaults=mapping.defaults;
    const assigned=Object.values(col);
    if(Object.keys(col).some(k=>!MAPPED_FIELDS.includes(k))||assigned.some(x=>typeof x!=='string'||!columns.includes(x))||
        new Set(assigned).size!==assigned.length||REQUIRED_MAPPED.some(k=>!Object.hasOwn(col,k))||
        Object.hasOwn(col,'rir')&&Object.hasOwn(col,'rpe'))
        throw Error('CSV_MAPPING_COLUMN_CONFLICT');
    if(Object.keys(defaults).some(k=>!DEFAULTABLE.includes(k))||
        DEFAULTABLE.some(k=>Object.hasOwn(col,k)===Object.hasOwn(defaults,k)))
        throw Error('CSV_MAPPING_EXPLICIT_DEFAULT_REQUIRED');
    const get=(row,k)=>Object.hasOwn(col,k)?row[columns.indexOf(col[k])]:defaults[k];
    const names=new Map(),targets=new Set();
    for(const x of mapping.exerciseLabels){
        if(!plain(x)||Object.keys(x).sort().join(',')!=='source,target'||!label(x.source,300)||!x.source.trim()||
            !label(x.target,300)||!x.target.trim()||names.has(x.source)||targets.has(x.target))
            throw Error('CSV_MAPPING_EXERCISE_CONFLICT');
        names.set(x.source,x.target);targets.add(x.target);
    }
    const observed=new Set(rows.map(row=>get(row,'exercise')));
    if(observed.size!==names.size||[...observed].some(x=>!names.has(x)))throw Error('CSV_MAPPING_EXERCISE_REVIEW_REQUIRED');
    return sortRows(rows.map(row=>{
        const sourceId=get(row,'workout'),status=get(row,'status'),rirText=get(row,'rir'),rpeText=get(row,'rpe');
        if(!label(sourceId,110)||!sourceId.trim())throw Error('CSV_MAPPING_WORKOUT_ID_REQUIRED');
        const rir=rirText!==undefined?numeric(rirText,0,10,true):
            rpeText!==undefined?(rpeText===''?null:10-numeric(rpeText,1,10,true)):null;
        return {date:get(row,'date'),workout:'external:'+mapping.namespace+':'+sourceId,program:get(row,'program'),
            exercise:names.get(get(row,'exercise')),set:numeric(get(row,'set'),1,1000,true),kind:get(row,'kind'),status,
            load:numeric(get(row,'load'),0,100000),unit:get(row,'unit'),reps:numeric(get(row,'reps'),1,1000,true),
            rir,rirSource:rir===null?null:rirText!==undefined?'external-rir':'external-rpe'};
    }));
}
const sourceFingerprint=(csv,mapping)=>fingerprint(mapping===undefined?csv:{csv,mapping});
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
export async function reviewCsvHistoryImport(w,{workspaceRevision,csv,mapping}={}){
    try{
        if(w?.revision!==workspaceRevision||!validateWorkspace(w)||w.activeWorkout)return fail('CSV_IMPORT_VIEW_STALE_OR_ACTIVE');
        if(!await verifyCsvHistoryImports(w))return fail('CSV_REFERENCE_HISTORY_INTEGRITY_REQUIRED');
        const incoming=normalize(csv,mapping),groups=grouped(incoming),existing=grouped((w.csvHistoryImports??[]).flatMap(b=>b.rows));
        const native=new Set([...reservedRemovedWorkoutIds(w),...(w.finishedWorkouts??[]).map(x=>x.workoutId),...(w.coachingReceipts??[]).map(x=>x.workoutId)]);
        const added=[];let existingWorkouts=0,existingRows=0;
        for(const [id,rows] of groups){
            if(native.has(id)){if(mapping!==undefined)return fail('CSV_MAPPED_NATIVE_ID_CONFLICT');existingWorkouts++;existingRows+=rows.length;continue;}
            if(existing.has(id)){
                if(!same(existing.get(id),rows))return fail('CSV_IMPORTED_WORKOUT_CONFLICT');
                existingWorkouts++;existingRows+=rows.length;continue;
            }
            added.push(...rows);
        }
        if(added.length&&(existing.size>=MAX_ROWS||(w.csvHistoryImports??[]).length>=MAX_BATCHES||
            (w.csvHistoryImports??[]).reduce((n,b)=>n+b.rows.length,0)+added.length>MAX_ROWS))return fail('CSV_REFERENCE_HISTORY_LIMIT');
        const body={policyVersion:'csv-reference-history-v1',importedAtRevision:workspaceRevision+1,sourceFingerprint:await sourceFingerprint(csv,mapping),rows:added};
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
        const incoming=normalize(request.csv,request.mapping),native=new Set([...reservedRemovedWorkoutIds(w),...(w.finishedWorkouts??[]).map(x=>x.workoutId),...(w.coachingReceipts??[]).map(x=>x.workoutId)]),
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
