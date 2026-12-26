// Workouts from another app's export, for both apps: Hevy, Strong, this app's
// own CSV, and any table that names a date, an exercise, a weight and reps
// (Boostcamp has no published format, so it is read that way). The file becomes
// the reference history the engine already keeps (csv-history-import.mjs):
// it shows in history and never steers a weight, since a file can't say which
// machine or bar a set was done on.
import {dayNumber} from './training-calendar.mjs';

const MAX_BYTES=8*1024*1024,MAX_ROWS=50000;
const HEADER=['date','workout','program','exercise','set','kind','status','load','unit','reps','rir','rpe_source'];
const SOURCES={hevy:'Hevy',strong:'Strong',boostcamp:'Boostcamp',other:'another app',pursuit:'Pursuit Iron'};
const refuse=(reason,message,extra={})=>({status:'history_file_refused',reason,message,...extra});

// Any delimiter, quoted fields, and rows shorter than the header (some exports leave empty ends off).
function table(text){
    if(text.charCodeAt(0)===0xfeff)text=text.slice(1);
    const head=text.slice(0,(text.search(/\r|\n/)+1||text.length+1)-1),count=c=>head.split(c).length;
    const cut=[',',';','\t'].sort((a,b)=>count(b)-count(a))[0],rows=[];
    let row=[],field='',quoted=false;
    const line=()=>{row.push(field);field='';if(row.some(x=>x.trim()))rows.push(row);row=[];if(rows.length>MAX_ROWS+1)throw Error('TOO_MANY_ROWS');};
    for(let i=0;i<text.length;i++){
        const c=text[i];
        if(quoted){if(c!=='"')field+=c;else if(text[i+1]==='"'){field+='"';i++;}else quoted=false;}
        else if(c==='"'&&!field.trim()){field='';quoted=true;}
        else if(c===cut){row.push(field);field='';}
        else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;line();}
        else field+=c;
    }
    line();
    return {columns:(rows.shift()??[]).map(x=>x.trim()),rows,cut};
}
const plain=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const NAMES={
    date:['starttime','startedat','date','workoutdate','performedat','completedat','loggedat','datetime','time'],
    workout:['title','workoutname','workout','sessionname','session','dayname','routine','routinename'],
    workoutId:['workoutid','workoutnumber'],
    exercise:['exercisetitle','exercisename','exercise','movement','lift'],
    order:['setorder'],type:['settype','type'],
    load:['weight','load','weightused','actualweight'],unit:['weightunit','unit','units'],
    reps:['reps','repetitions','repscompleted','actualreps'],rpe:['rpe','actualrpe'],rir:['rir','actualrir'],
};
function columnsOf(columns){
    const at={},names=columns.map(plain);
    for(const [k,list] of Object.entries(NAMES))for(const n of list){const i=names.indexOf(n);if(i>=0){at[k]=i;break;}}
    // "Workout #" and a weight that names its unit: weight_lbs, Weight (kg).
    if(at.workoutId===undefined){const i=columns.findIndex(c=>/^workout\s*#$/i.test(c));if(i>=0)at.workoutId=i;}
    let unit=null;
    if(at.load===undefined)for(const [re,u] of [[/^(?:weight|load)(?:lbs?|pounds?)$/,'lb'],[/^(?:weight|load)(?:kgs?|kilograms?)$/,'kg']]){
        const i=names.findIndex(n=>re.test(n));if(i>=0){at.load=i;unit=u;break;}}
    return {at,unit,names};
}
const sourceOf=(names,text)=>names.includes('exercisetitle')&&names.includes('setindex')?'hevy':names.includes('setorder')&&names.includes('exercisename')?'strong':/boostcamp/i.test(text.slice(0,2000))?'boostcamp':'other';

const MONTHS=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const two=n=>String(n).padStart(2,'0');
// A reader for the file's dates: '2024-12-25 18:02:11', '25 Dec 2024, 18:02', 'Dec 25, 2024, 6:02 PM', '12/25/2024'.
// With both numbers up to 12 all through the file, the month is taken first, as US exports write it.
function dateReader(samples){
    const dayFirst=samples.some(s=>{const m=/^(\d{1,2})[/.](\d{1,2})[/.]\d{4}/.exec(s);return m&&Number(m[1])>12;});
    return s=>{
        let m,y,mo,d;
        if((m=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s)))[y,mo,d]=[m[1],m[2],m[3]];
        else if((m=/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})/.exec(s)))[d,mo,y]=[m[1],MONTHS.indexOf(m[2].toLowerCase())+1,m[3]];
        else if((m=/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(s)))[mo,d,y]=[MONTHS.indexOf(m[1].toLowerCase())+1,m[2],m[3]];
        else if((m=/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})/.exec(s)))[mo,d,y]=dayFirst?[m[2],m[1],m[3]]:[m[1],m[2],m[3]];
        else return null;
        const date=y+'-'+two(Number(mo))+'-'+two(Number(d));
        if(dayNumber(date)===null)return null;
        const t=/(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp])?/.exec(s.slice(m[0].length));
        const h=t&&(t[3]?Number(t[1])%12+(/p/i.test(t[3])?12:0):Number(t[1]));
        return {date,time:t&&h<24?two(h)+':'+t[2]:null};
    };
}
// Text that a spreadsheet can't read as a formula and the engine keeps as a label.
const words=(s,max)=>String(s??'').replace(/[\u0000-\u001f\u007f]+/g,' ').trim().replace(/^[=+\-@\s]+/,'').slice(0,max).trim();
const KIND=t=>/^w|warm/i.test(t)?'warmup':/^d$|drop/i.test(t)?'extension':'working';

/**
 * A file's sets as the engine's own CSV rows. unit is needed only when the file
 * doesn't say (reason UNIT_REQUIRED). skipped counts rows without a weight or
 * reps set: cardio, timed holds, notes and rest timers.
 */
export function readExport(text,{unit=null}={}){
    if(typeof text!=='string'||!text.trim())return refuse('EMPTY_FILE','That file is empty.');
    if(text.length>MAX_BYTES)return refuse('FILE_TOO_LARGE','That file is larger than 8 MB.');
    let t;try{t=table(text);}catch{return refuse('TOO_MANY_ROWS','That file has more than 50,000 sets. Export a shorter range.');}
    if(JSON.stringify(t.columns)===JSON.stringify(HEADER))return {status:'history_file_read',source:'pursuit',label:SOURCES.pursuit,csv:text,sets:t.rows.length,skipped:0,unit:null};
    const {at,unit:named,names}=columnsOf(t.columns);
    if(['date','exercise','load','reps'].some(k=>at[k]===undefined))
        return refuse('NOT_A_WORKOUT_EXPORT','This doesn\'t look like a workout export. It needs a date, an exercise, a weight and reps for each set.');
    if(!t.rows.length)return refuse('EMPTY_FILE','That file has no sets in it.');
    const source=sourceOf(names,text),cell=(r,k)=>at[k]===undefined?'':(r[at[k]]??'').trim();
    const own=r=>/^k/i.test(cell(r,'unit'))?'kg':/^(l|p)/i.test(cell(r,'unit'))?'lb':named??(['lb','kg'].includes(unit)?unit:null);
    const number=s=>{const x=t.cut===','?s:s.replace(',','.');return /^\d+(?:\.\d+)?$/.test(x)?Number(x):null;};
    const read=dateReader(t.rows.map(r=>cell(r,'date'))),out=[],places=new Map();
    let skipped=0,badDates=0,needsUnit=false;
    for(const r of t.rows){
        const exercise=words(cell(r,'exercise'),200),reps=number(cell(r,'reps')),rawLoad=cell(r,'load'),load=rawLoad===''?0:number(rawLoad),order=cell(r,'order');
        if(!exercise||!Number.isSafeInteger(reps)||reps<1||reps>1000||load===null||load>100000||/rest|note/i.test(order)){skipped++;continue;}
        const when=read(cell(r,'date'));
        if(!when){badDates++;continue;}
        const u=own(r);if(!u){if(load>0)needsUnit=true;}
        // One workout is one start time and name; the id shows both.
        const title=words(cell(r,'workout'),60)||'Workout',id='external:'+source+':'+when.date+(when.time?' '+when.time:'')+(cell(r,'workoutId')?' #'+words(cell(r,'workoutId'),12):'')+' '+title;
        const key=JSON.stringify([id,exercise]),set=(places.get(key)??0)+1;
        if(set>1000){skipped++;continue;}
        places.set(key,set);
        const rpe=number(cell(r,'rpe')),rir=number(cell(r,'rir')),left=rir??(rpe===null?null:10-rpe),rated=Number.isSafeInteger(left)&&left>=0&&left<=10;
        out.push([when.date,id,'Imported from '+SOURCES[source],exercise,set,KIND(cell(r,'type')||(/^[a-z]/i.test(order)?order:'')),'performed',Math.round(load*100)/100,u??'lb',reps,
            rated?left:null,rated?(rir!==null?'external-rir':'external-rpe'):null]);
    }
    if(needsUnit)return refuse('UNIT_REQUIRED','Which unit are the weights in?',{source,label:SOURCES[source]});
    if(!out.length)return badDates?refuse('DATES_UNREADABLE','The dates in this file can\'t be read.'):refuse('NO_SETS','No sets with a weight and reps were found in this file.');
    const quote=v=>v===null?'':/[",\r\n]/.test(String(v))?'"'+String(v).replaceAll('"','""')+'"':String(v);
    return {status:'history_file_read',source,label:SOURCES[source],unit:named??unit,sets:out.length,skipped:skipped+badDates,rows:out,csv:null,
        encode:rows=>[HEADER,...rows].map(r=>r.map(quote).join(',')).join('\n')+'\n'};
}

async function importedRows(session,rev){
    const rows=[];
    for(let offset=0,more=true;more;offset+=100){
        const r=await session.readCsvHistoryImports({workspaceRevision:rev,offset,limit:100});
        if(r?.status!=='csv_reference_history_ready')return null;
        rows.push(...r.rows);more=r.hasMore;
    }
    return rows;
}
// The file as the engine would add it: a workout added before stays as it is, also when the file now has it differently.
async function prepared(session,{text,unit=null}={}){
    const f=readExport(text,{unit});
    if(f.status!=='history_file_read')return {result:f};
    const s=await session.read(),rev=s?.workspaceRevision;
    if((s?.freestyleView??s?.view)?.activeWorkout)return {result:refuse('ACTIVE_WORKOUT','Finish your workout first, then import.')};
    let csv=f.csv,dates=[],workouts=null,sets=f.sets,known=0;
    if(f.rows){
        const have=new Set((await importedRows(session,rev)??[]).map(r=>r.workout)),all=new Set(f.rows.map(r=>r[1])),fresh=f.rows.filter(r=>!have.has(r[1]));
        known=[...all].filter(id=>have.has(id)).length;workouts=all.size-known;sets=fresh.length;dates=fresh.map(r=>r[0]).sort();
        if(!fresh.length)return {result:{status:'history_file_ready',source:f.source,label:f.label,workouts:0,sets:0,known,skipped:f.skipped,from:null,to:null,fingerprint:null}};
        csv=f.encode(fresh);
    }
    const r=await session.reviewCsvHistoryImport({workspaceRevision:rev,csv});
    if(r?.status==='csv_history_import_unchanged')return {result:{status:'history_file_ready',source:f.source,label:f.label,workouts:0,sets:0,known:r.proposal.summary.existingWorkouts,skipped:0,from:null,to:null,fingerprint:null}};
    if(r?.status!=='csv_history_import_review')return {result:refuse(r?.reason??'REFUSED',r?.reason==='CSV_REFERENCE_HISTORY_LIMIT'?'That\'s more imported history than the app keeps (50,000 sets).':'This file can\'t be imported.')};
    const n=r.proposal.summary;
    return {csv,rev,review:r,result:{status:'history_file_ready',source:f.source,label:f.label,workouts:workouts??n.newWorkouts,sets:f.rows?sets:n.newRows,known:f.rows?known:n.existingWorkouts,
        skipped:f.skipped,from:dates[0]??null,to:dates.at(-1)??null,fingerprint:r.approvalFingerprint}};
}

/** What a file would add. Saves nothing. unit ('lb' or 'kg') answers UNIT_REQUIRED. */
export const readHistoryFile=async(session,q)=>(await prepared(session,q)).result;

/** Adds it, as readHistoryFile's fingerprint reviewed it. */
export async function importHistoryFile(session,{text,unit=null,fingerprint}={}){
    const p=await prepared(session,{text,unit});
    if(!p.review)return p.result;
    if(p.review.approvalFingerprint!==fingerprint)return refuse('REVIEW_AGAIN','Your data changed since this file was checked. Check it again.');
    const a=await session.acceptCsvHistoryImport({workspaceRevision:p.rev,csv:p.csv,fingerprint,accepted:true});
    return a?.status==='csv_history_import_committed'?{...p.result,status:'history_file_imported'}:refuse(a?.reason??'REFUSED','Not imported. Try again.');
}

const num=n=>Number(n.toFixed(2)).toLocaleString('en-US');
/** Every imported workout, newest first, as history lists it. */
export function importedWorkoutsView(rows){
    const by=new Map();
    for(const r of rows)(by.get(r.workout)??by.set(r.workout,[]).get(r.workout)).push(r);
    return [...by].map(([id,sets])=>{
        const lifts=new Map();for(const r of sets)(lifts.get(r.exercise)??lifts.set(r.exercise,[]).get(r.exercise)).push(r);
        const m=/^external:[a-z]+:\d{4}-\d{2}-\d{2}(?: (\d{2}:\d{2}))?(?: #\S+)? (.+)$/.exec(id),first=sets[0],work=sets.filter(r=>r.kind==='working'&&r.status==='performed').length;
        return {id,date:first.date,time:m?.[1]??null,title:m?.[2]??first.program,source:first.program,sets:work,
            text:lifts.size+(lifts.size===1?' lift':' lifts')+' · '+work+(work===1?' set':' sets'),
            lifts:[...lifts].map(([name,rs])=>({name,sets:rs.filter(r=>r.status==='performed').map(r=>({kind:r.kind,load:r.load,unit:r.unit,reps:r.reps,rir:r.rir,
                text:(r.load>0?num(r.load)+' '+r.unit+' × ':'')+r.reps+(r.load>0?'':' reps')}))}))};
    }).sort((a,b)=>a.date===b.date?(b.time??'').localeCompare(a.time??''):a.date<b.date?1:-1);
}
export async function importedWorkouts(session){
    const s=await session.read(),rows=await importedRows(session,s?.workspaceRevision);
    return rows?{status:'imported_workouts_ready',workouts:importedWorkoutsView(rows)}:{status:'imported_workouts_unavailable',workouts:[]};
}
