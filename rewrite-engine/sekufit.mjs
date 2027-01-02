// A fixed, versioned prescription. Store decisions and results, never regenerate the cycle.
import {reviewFinishedPerformance,repMax} from './performance-records.mjs';
import {days} from './sekufit-rows.mjs';
import {EXERCISE_MAP} from '../modules/next-engine/exercise-db.js';

export const title='SekuFit Advanced';
export const mains=['back_squat','barbell_bench','conventional_deadlift','barbell_ohp'];
export const catalog=new Map(EXERCISE_MAP);
catalog.set('cable-serratus-punch',{id:'cable-serratus-punch',name:'Cable Serratus Punch',equipment:['cable'],
    movementFamily:'protraction',muscles:{serratus:{role:'primary',credit:1}}});
const labels=['Upper','Lower','Push','Pull','Legs','Push · Bench volume','Pull · Deadlift','Legs','Upper · Bench focus','Lower · Squat',
    'Full body A · Squat','Full body B · Bench','Full body C · Deadlift','Full body D · Overhead press','Optional speed primer'];
const wave=[[5,5,3,3,77.5],[4,4,2,3,80],[4,4,2,2,82.5],[3,3,1,2,87.5],[2,3,1,1,90],[2,3,1,2,90],[1,2,1,1,95]];
const effort=[[2,3,1,2],[2,2,1,2],[1,2,1,1],[1,1,0,1],[3,4,3,4],[2,2,1,2],[1,2,1,1],[1,1,0,1],[0,1,0,0],[3,4,3,4]];
export const emphasis=w=>[3,4,7,8,9].includes(w);
export const deload=w=>w===5||w===10;
const pairRounds=(out,a,b)=>{
    for(let n=1;n<=Math.max(a.sets,b?.sets??0);n++)for(const lift of [a,b]){
        if(!lift||n>lift.sets)continue;
        const {amp,...row}=lift;
        out.push({...row,n,rest:lift===a&&b&&n<=b.sets?0:lift.rest,amp:n===lift.sets?amp:''});
    }
};
export function prescription(w,d,{recovered=[],single=false,alternate={},extra=[],fatigue=false}={}){
    if(!Number.isInteger(w)||w<1||w>18||!Number.isInteger(d)||d<0||d>=(w===18?2:5))throw Error('Invalid session');
    const phase=w<=10?deload(w)?'Deload':'Hypertrophy':w<=15?'Strength':'Peak';
    const out=[],idx=(w<=10?0:w<=15?5:10)+d;
    if(w===18){
        const order=d?mains:[mains[0],mains[1],mains[3],mains[2]];
        for(const id of order){
            const reps=id===mains[2]||d?1:2,sets=d?3:2;
            for(let n=1;n<=sets;n++)out.push({id,sets,n,lo:reps,hi:reps,rir:d?[]:[5],rest:240,mode:d?'test':'primer',
                pct:d?[90,97,null][n-1]:id===mains[2]?70:72.5,note:d?['Opener · 90–92%, fast single','Second attempt · 97–100%','PR attempt · choose your load'][n-1]:'Fast, crisp reps'});
        }
        return {phase,label:d?'1RM test':'Early primer',out};
    }
    const lifts=days[idx].map(([id,sets,lo,hi,rest,mode,pair,note,rir],i)=>{
        let pct=null,amp='';
        if(w<=10){
            if(id==='pec-deck'&&alternate.fly)id='inc-cable-fly';
            if(id==='conventional_deadlift'&&alternate.rdl)id='rdl';
            if(id==='straight-bar-pushdown'&&alternate.rope)id='rope-pushdown';
            if(id==='seated-calf'&&d===4&&alternate.standing)id='standing_calf';
            const compound=catalog.get(id).flags?.compound||['walking-lunge','machine-hip-thrust'].includes(id);
            rir=effort[w-1].slice(compound?0:2,compound?2:4);
            if(id==='neck-curl')rir=w<=2?[2,3]:[1,2];
            if(w===1&&['machine_press','walking-lunge','machine-hip-thrust'].includes(id))rir=days[idx][i][8];
            if(emphasis(w)&&note.includes('Priority')&&recovered.includes(id)&&!fatigue)sets++;
            if(deload(w)){
                // Distribute rounding across odd prescriptions, preserving every exercise.
                const odd=days.slice(0,idx).flat().concat(days[idx].slice(0,i)).filter(x=>x[1]%2).length;
                sets=Math.floor(sets/2)+(sets%2)*(odd%2);rir=[3,4];
            }
            if(note.startsWith('Wks')){
                if(w>=6&&w<=9)amp=note.includes('Drop')?'drop':'partials';
                note='';
            }
        }else if(mode==='wave'||mode==='peak'){
            const [a,b,c,e,p]=wave[w-11];lo=a;hi=b;rir=[c,e];pct=p;
            if(w===17)sets=2;
        }else if(mode==='speed'){pct=67.5;rir=[5];note='Move fast. Rest instead if fatigued.';}
        else if(mode==='hold'&&w===17){sets=extra.includes(id)?2:1;hi=lo;rir=[4];}
        else if(mode==='backoff')pct=id==='paused-deadlift'?87.5:90;
        return {id,sets,lo,hi,rest,mode,pair,note,rir,pct,amp};
    });
    for(let i=0;i<lifts.length;i++){
        const a=lifts[i];
        if([14,15].includes(w)&&a.mode==='wave'&&!fatigue&&(single===true||single?.includes?.(a.id)))
            out.push({...a,mode:'single',n:1,sets:1,lo:1,hi:1,pct:null,rir:w===14?[2]:[1,2],note:'Optional overwarm single'});
        pairRounds(out,a,a.pair?lifts[++i]:null);
    }
    return {label:labels[idx],phase,out};
}
export const priorities=d=>days[d].filter(x=>x[7].includes('Priority')).map(x=>x[0]);
export const available=(w,d)=>days[(w<=10?0:w<=15?5:10)+d];
const round=x=>Math.round(x*100)/100;
const safe=(x,upper)=>Number.isFinite(x)&&x>=0&&x<=upper;
const ok=(v,msg)=>{if(!v)throw Error(msg);};
const dateNum=date=>Date.parse(date+'T00:00:00Z')/86400000;
export const restDays=(s,date)=>dateNum(date)-dateNum(s.history.at(-1)?.date)-1;
// The same Epley calculation as Progress. Keep a measured single distinct
// from an estimate. Use one completed exposure per lift, never a variant.
export function peakBasis(s,id){
    if(s.config.max[id])return {value:s.config.max[id],source:'Manual max'};
    for(let i=s.history.length-1;i>=0;i--){
        const h=s.history[i];
        if(h.week>15||deload(h.week))continue;
        let best=null;
        for(const l of h.logs){
            if(l.id!==id||l.skip||!['dynamic','wave','single'].includes(l.mode)||
                !(l.load>0)||!Number.isInteger(l.reps)||l.reps<1||l.reps>10)continue;
            const value=repMax(l.load,l.reps);
            if(value>0&&value<=5000&&(!best||value>best.value))
                best={value,source:'Week '+h.week+' · '+l.load+' × '+l.reps,estimated:l.reps!==1};
        }
        if(best)return best;
    }
    return s.priorMax?.[id]??null;
}

export function peakTargets(s,id){
    const basis=peakBasis(s,id);
    if(!basis)return null;
    const step=s.config.steps[id]??s.config.step;
    const target=pct=>round(Math.round(basis.value*pct/100/step)*step);
    return {...basis,week16:target(90),week17:target(95),primer:target(id==='conventional_deadlift'?70:72.5),
        opener:target(90),second:target(97),third:round((Math.floor(basis.value/step)+1)*step)};
}

function priorMax(workouts,unit,today,missing){
    const cutoff=dateNum(today),recent=(workouts??[]).filter(w=>{
        const day=Math.floor(w.finishedAt/86400000);
        return day<=cutoff&&day>=cutoff-42&&w.rows?.some(r=>mains.includes(r.identity?.exerciseId));
    });
    const result={};
    // Verify each workout independently, as the History screen does. Never
    // turn ambiguous IDs or a failed replay into evidence for any lift.
    const seen=new Set(),duplicates=new Set(),unverified=new Set();
    for(const w of workouts??[]){
        if(seen.has(w.workoutId))duplicates.add(w.workoutId);
        seen.add(w.workoutId);
    }
    for(const w of recent){
        const performance=duplicates.has(w.workoutId)?null:reviewFinishedPerformance([w],{includeStrengthEvidence:true});
        if(!performance?.strengthEvidence){
            for(const row of w.rows)unverified.add(row.identity?.exerciseId);
            continue;
        }
        for(const e of performance.strengthEvidence){
            const [id,,,,from]=JSON.parse(e.scope);
            if(!mains.includes(id)||!['kg','lb'].includes(from))continue;
            const value=round(e.estimated1RM/100*(from===unit?1:from==='lb'?0.45359237:1/0.45359237));
            const last=result[id];
            if(value>0&&value<=5000&&(!last||e.completedAt>last.at))
                result[id]={value,at:e.completedAt,estimated:e.reps!==1,source:new Date(e.completedAt).toISOString().slice(0,10)+' · '+e.load+' '+from+' × '+e.reps};
        }
    }
    for(const id of mains){
        if(result[id])continue;
        const matches=w=>w.rows?.some(r=>r.identity?.exerciseId===id&&r.kind==='working'&&r.status==='performed');
        missing[id]=unverified.has(id)?'Could not verify a matching workout. Check its entry in History.':
            recent.some(matches)?'No eligible working set with a positive load and 1–10 reps.':
            workouts?.some(matches)?'No matching working set within the last 42 days.':
            'No completed working set for this exact lift in regular workouts.';
    }
    return result;
}

export function nextSet(s){
    const a=s.active,row=a?.out[a.logs.length];
    if(!row)return null;
    const {id,mode,pct,n,hi}=row,{unit,step}=s.config;
    const basis=mains.includes(id)&&(pct||mode==='test')?peakBasis(s,id):null;
    const increment=s.config.steps?.[id]??step;
    const toStep=x=>round(Math.round(x/increment)*increment);
    const prior=s.history.findLast(h=>h.day===s.day&&h.logs.some(l=>l.id===id&&l.mode===mode)&&!deload(h.week));
    const prev=prior?.logs.filter(l=>l.id===id&&l.mode===mode)??[];
    const last=prev[n-1]??prev.at(-1);
    let load=null;
    if(mode==='backoff'){
        const main=a.logs.findLast(l=>l.mode==='wave'&&l.reps>0);
        if(main)load=toStep(main.load*pct/100);
    }else if(pct&&basis)load=toStep(basis.value*pct/100);
    if(mode==='wave'&&last){
        const lower=id===mains[0]||id===mains[2],factor=unit==='kg'?1/2.20462:1;
        const jump=Math.ceil((lower?5:2.5)*factor/increment-0.0001)*increment;
        const ready=!a.fatigue&&prev.every(l=>l.speed&&l.rir>=l.target&&l.reps>=l.lo);
        load=ready&&jump<=(lower?10:5)*factor?round(last.load+jump):last.load;
    }
    if(last&&['dynamic','double','hold'].includes(mode)){
        const up=l=>l.reps>=hi;
        const increase=!deload(s.week)&&!a.fatigue&&(mode==='dynamic'?up(last):mode==='double'&&prev.every(up));
        load=round((mode==='double'?prev[0]:last).load+(increase?increment:0));
    }
    if(mode==='double')load=a.logs.find(l=>l.id===id)?.load??load;
    if(mode==='test'&&n===3&&basis)load=peakTargets(s,id).third;
    return {...row,load};
}
export function advance(state,action,today,now=Date.now()){
    const s=structuredClone(state),a=s.active;
    ok(Number.isInteger(dateNum(today)),'Date required');
    if(action.type==='maxes'){
        ok((!a||s.week<=10)&&s.week<=18,'Update maxes between strength or peak sessions.');
        s.config=createCycle({...s.config,max:action.max}).config;
        return s;
    }
    if(action.type==='start'){
        ok(!a&&s.week<=18,'Session unavailable');
        if(s.week===18&&s.day===1)ok(restDays(s,today)>=2,'Allow two full rest days before testing.');
        const speed=s.week>=16&&s.week<=17&&s.day===4;
        if(speed&&s.week===17)ok(s.history.filter(h=>h.week===17).reduce((n,h)=>n+h.logs.length,0)<=16,'Take the rest day to stay within 22 sets.');
        ok(!speed||!action.fatigue,'Skip speed work when fatigued.');
        const options={...action,alternate:s.config.alternate};
        if(s.week===17&&s.day<4){
            const used=s.history.filter(h=>h.week===17).reduce((n,h)=>n+h.logs.length-4,0);
            ok(used+(options.extra?.length??0)<=6,'Keep week 17 within 22 sets.');
        }
        s.active={...prescription(s.week,s.day,options),logs:[],fatigue:!!action.fatigue};
        return s;
    }
    if(action.type==='undo'){ok(a?.logs.length,'No set to undo');a.logs.pop();delete a.restUntil;return s;}
    if(action.type==='log'){
        const row=nextSet(s),{load,reps,rir,speed,extension,skip}=action;
        ok(row,'No set due');
        if(skip)ok(['single','test'].includes(row.mode),'Required set');
        else{
            ok(safe(load,5000)&&Number.isInteger(reps)&&safe(reps,500)&&safe(rir,10),'Enter load, reps and RIR.');
            if(row.mode==='test')ok(load>0&&reps<=1,'Record a single or a missed attempt.');
            if(row.mode==='wave')ok(typeof speed==='boolean','Confirm bar speed.');
            if(row.amp)ok(extension&&(extension.skip===true||(Number.isInteger(extension.reps)&&extension.reps>0&&extension.reps<=500&&
                (row.amp==='partials'||(safe(extension.load,5000)&&extension.load<load)))),'Log the final extension or explicitly skip it.');
        }
        if(action.step!=null){
            ok(safe(action.step,100)&&action.step>=0.01,'Check increment.');
            s.config.steps[row.id]=action.step;
        }
        a.restUntil=skip||!row.rest?0:now+row.rest*1000;
        a.logs.push({id:row.id,n:row.n,mode:row.mode,lo:row.lo,target:row.rir[0]??0,...(skip?{skip:true}:{load,reps,rir,
            ...(row.mode==='wave'?{speed}:{}),...(row.amp?{amp:row.amp,extension:extension.skip?{skip:true}:{reps:extension.reps,load:row.amp==='drop'?extension.load:load}}:{})})});
        return s;
    }
    const rest=action.type==='rest'&&!a&&[16,17].includes(s.week)&&s.day===4;
    ok(rest||action.type==='finish'&&a&&a.logs.length===a.out.length,'Finish all scheduled sets.');
    s.history.push({week:s.week,day:s.day,date:today,finishedAt:now,label:rest?'Rest':a.label,logs:rest?[]:a.logs});
    s.active=null;
    if(++s.day===(s.week===18?2:5)){s.week++;s.day=0;}
    return s;
}
export function createCycle({unit='lb',step=unit==='kg'?2.5:5,max={},steps={},alternate={}}={}){
    ok(['lb','kg'].includes(unit)&&safe(step,100)&&step>=0.01,'Check load increment.');
    for(const [id,v] of Object.entries(max))ok(mains.includes(id)&&safe(v,5000)&&v>0,'Check maxes.');
    for(const [id,v] of Object.entries(steps))ok(catalog.has(id)&&safe(v,100)&&v>=0.01,'Check increments.');
    return {version:1,week:1,day:0,config:{unit,step,max,steps,alternate},active:null,history:[]};
}

// Use the existing workspace transaction, so both backups and cold starts
// carry the exact in-flight set and the athlete's original plans together.
export async function cycleCommand(store,request,today){
    const w=await store.read(),cycle=w.sekuFit??null;
    const missing={},workoutCount=w.finishedWorkouts?.length??0;
    const view=(s,revision)=>({status:'cycle_ready',cycle:s,revision,today,locked:!!w.activeWorkout,missing,workoutCount,
        recent:s?.priorMax??(!s?priorMax(w.finishedWorkouts,'lb',today,missing):{})});
    if(cycle&&cycle.version!==1)throw Error('Unsupported saved cycle. Update the app.');
    // Enrich old saves in memory too. Reading the Peak tab never writes a workout.
    const hydrate=c=>{
        if(!c)return c;
        // Refresh the fallback between workouts, then keep the peak reference
        // fixed through the taper. Never change an issued load on a cold resume.
        if(c.priorMax&&((c.active&&(c.week>=11||request.type!=='read'))||c.week>16||c.week===16&&c.day>0))return c;
        return {...c,priorMax:priorMax(w.finishedWorkouts,c.config.unit,today,missing)};
    };
    if(request.type==='read')return view(hydrate(cycle),w.revision);
    ok(w.revision===request.revision,'Workspace changed. Reload the cycle.');
    ok(!w.activeWorkout,'Finish the current workout first.');
    let next;
    if(request.type==='create'){
        ok(!cycle,'A cycle is already saved.');
        next=hydrate(createCycle(request.config));
    }else{
        ok(cycle,'Save the template first.');
        next=advance(hydrate(cycle),request,today);
    }
    const {fingerprint}=await import('./plan-operations.mjs');
    const updated={...w,revision:w.revision+1,sekuFit:next};
    ok(await store.compareAndSwap({revision:w.revision,fingerprint:await fingerprint(w)},updated),'Workspace changed. Reload the cycle.');
    return view(next,updated.revision);
}
