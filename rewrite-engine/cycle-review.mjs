// What a cycle will create, for the review screen both apps show before a
// plan is saved: sets each week (peak and deload marked), sets by muscle for
// a chosen week against its range (minimum, target, ceiling), the lifts
// behind each number with how much each one counts, and the audit's notes.
// One view model from the program audit; web and Android render it as is.
import {auditProgram} from './program-audit.mjs';
import {curlShare} from './curl-bias.mjs';
import {methodPolicyForSplit,publicSplitName} from '../modules/next-engine/method-policy.js';
import {DAY_INTENT_MUSCLES} from './automatic-intent.mjs';

export const LABEL=Object.freeze({chest:'Chest',back:'Back',lats:'Lats',upper_back:'Upper back',lower_back:'Lower back',
    shoulders:'Shoulders',front_delts:'Front delts',side_delts:'Side delts',rear_delts:'Rear delts',biceps:'Biceps',triceps:'Triceps',
    forearms:'Forearms',quads:'Quads',hamstrings:'Hamstrings',glutes:'Glutes',calves:'Calves',adductors:'Adductors',abductors:'Abductors',
    core:'Abs',traps:'Traps',neck:'Neck'});
// Groups show one row; heads show its parts. Back always shows as its parts
// (lats, upper back, lower back), never as a whole.
export const REVIEW_GROUPS=Object.freeze({shoulders:['front_delts','side_delts','rear_delts']});
export const ORDER=Object.freeze(['chest','lats','upper_back','lower_back','shoulders','front_delts','side_delts','rear_delts','biceps','triceps',
    'forearms','quads','hamstrings','glutes','calves','adductors','abductors','core','traps','neck']);
const PHASE=Object.freeze({hypertrophy_accumulation:'Hypertrophy',mixed_accumulation:'Mixed',strength_accumulation:'Strength',
    foundation:'Foundation',intensification:'Intensification',peak:'Peak',maintenance:'Maintenance',recovery:'Deload'});
const INTENT=Object.freeze({full:'Full body',upper:'Upper',lower:'Lower',push:'Push',pull:'Pull',legs:'Legs',chest:'Chest',back_day:'Back',
    shoulders:'Shoulders',arms:'Arms',chest_back:'Chest + Back',shoulders_arms:'Shoulders + Arms',torso:'Torso',limbs:'Limbs',glute:'Glutes',core_day:'Core'});
const r1=n=>Math.round(n*10)/10;
const sum=(xs,f)=>xs.reduce((n,x)=>n+f(x),0);
// Plain words for each audit rule, as the review lists them.
const NOTE={
    WEEK_MUSCLE_LOW:v=>`Week ${v.week}: ${LABEL[v.muscle]??v.muscle} ${v.sets} sets, below its ${v.min}-set minimum`,
    WEEK_MUSCLE_UNFAIR_SHARE:v=>`Week ${v.week}: ${LABEL[v.muscle]??v.muscle} ${v.sets} sets, short of its share of the time`,
    WEEK_MUSCLE_HIGH:v=>`Week ${v.week}: ${LABEL[v.muscle]??v.muscle} ${v.sets} sets, above its ${v.max}-set ceiling`,
    WEEK_NO_DIRECT_WORK:v=>`Week ${v.week}: no direct ${(LABEL[v.muscle]??v.muscle).toLowerCase()} work`,
    WEEK_ONCE_A_WEEK:v=>`Week ${v.week}: ${LABEL[v.muscle]??v.muscle} trained ${v.days} day${v.days===1?'':'s'}`,
    WEEK_DAY_BALANCE:v=>`Week ${v.week}: days run from ${v.fewest} to ${v.most} sets`,
    WEEK_PUSH_PULL_BALANCE:v=>`Week ${v.week}: pushing ${v.push} sets against pulling ${v.pull}`,
    WEEK_QUAD_HAM_BALANCE:v=>`Week ${v.week}: quads ${v.quads} sets against hamstrings ${v.hamstrings}`,
    BLOCK_VOLUME_DROPS:v=>`Week ${v.week}: ${LABEL[v.muscle]??v.muscle} drops from ${v.from} to ${v.to} sets`,
    BLOCK_TOTAL_DROPS:v=>`Week ${v.week}: total drops from ${v.from} to ${v.to} sets`,
    BLOCK_ROSTER_CHANGED:v=>`Week ${v.week}: day ${String(v.dayId).slice(1)} changes lifts mid-block`,
    CYCLE_PHASE_VOLUME_ORDER:v=>`${PHASE[v.phase]??v.phase} block averages ${Math.round(v.mean)} sets, more than the ${(PHASE[v.previousPhase]??v.previousPhase).toLowerCase()} block before it`,
    DAY_OVER_TIME:v=>`Week ${v.week}: day ${String(v.dayId).slice(1)} runs ${v.minutes} of ${v.cap} minutes`,
    DAY_MUSCLE_OVERLOAD:v=>`Week ${v.week}: ${LABEL[v.muscle]??v.muscle} ${v.sets} sets on day ${String(v.dayId).slice(1)}`,
    DAY_MISSING_PATTERN:v=>`Week ${v.week}: day ${String(v.dayId).slice(1)} has no ${String(v.pattern??'').replace(/_/g,' ')}`,
};
const noteText=v=>(NOTE[v.rule]??(x=>`Week ${x.week??''}: ${x.rule}`))(v);

function status(sets,range){
    if(!range)return 'none';
    if(sets<range.min-.01)return 'low';
    if(sets>range.max+.01)return 'high';
    return 'ok';
}
function row(key,m,heads){
    const sets=r1(m.sets),range=m.range??null;
    return {key,label:LABEL[key]??key,sets,direct:m.direct??0,days:m.days??0,range,status:status(sets,range),
        lifts:(m.lifts??[]).map(l=>({exerciseId:l.exerciseId,name:l.name,day:Number(String(l.dayId).slice(1)),sets:l.sets,
            credit:l.credit,counts:r1(l.sets*l.credit),direct:l.direct===true})),
        ...(heads?{heads}:{})};
}
// A group row (shoulders): its own dose where the audit has one,
// otherwise the sum of its parts, with the parts as heads.
function groupRow(key,muscles){
    const parts=REVIEW_GROUPS[key].filter(k=>muscles[k]).map(k=>row(k,muscles[k]));
    if(!parts.length&&!muscles[key])return null;
    const own=muscles[key];
    if(own)return row(key,own,parts);
    const ranged=parts.filter(p=>p.range);
    const range=ranged.length?{min:r1(sum(ranged,p=>p.range.min)),target:r1(sum(ranged,p=>p.range.target)),max:r1(sum(ranged,p=>p.range.max))}:null;
    const lifts=new Map();
    for(const p of parts)for(const l of p.lifts){const k=l.exerciseId+'@'+l.day,x=lifts.get(k);
        if(x){x.counts=r1(x.counts+l.counts);x.credit=r1(x.credit+l.credit);x.direct=x.direct||l.direct;}else lifts.set(k,{...l});}
    const sets=r1(sum(parts,p=>p.sets));
    return {key,label:LABEL[key],sets,direct:sum(parts,p=>p.direct),days:Math.max(0,...parts.map(p=>p.days)),range,status:status(sets,range),
        lifts:[...lifts.values()].sort((a,b)=>b.counts-a.counts),heads:parts};
}

// plan: a reviewed plan (weeks with sessions and audits); catalog: EXERCISES.
// week: index of the week whose muscles to show; byHead: the delts instead of Shoulders.
export function cycleReview(plan,catalog,{week=0,byHead=false,constrained=null,dropped=null}={}){
    const audit=auditProgram(plan,catalog,{constrained});
    const weeks=audit.weeks.map((w,i)=>({index:i,week:w.week,phase:w.phase,phaseLabel:PHASE[w.phase]??w.phase,total:w.total,
        taper:w.phase==='peak',deload:w.phase==='recovery',blockStart:i===0||audit.weeks[i-1].blockId!==w.blockId,limited:w.limited??null}));
    const index=Math.max(0,Math.min(weeks.length-1,week|0)),w=audit.weeks[index];
    const muscles=w?.muscles??{},rows=[];
    for(const key of ORDER){
        if(REVIEW_GROUPS[key]){
            if(byHead)continue;
            const g=groupRow(key,muscles);if(g)rows.push(g);continue;
        }
        const parent=Object.keys(REVIEW_GROUPS).find(g=>REVIEW_GROUPS[g].includes(key));
        if(parent&&!byHead)continue;
        const m=muscles[key];if(!m)continue;
        // Muscles with no range and no work (abductors on most plans) stay out.
        if(!m.range&&!(m.sets>0))continue;
        const r=row(key,m);
        // How many of the biceps sets are brachialis curls (curl-bias.mjs).
        if(key==='biceps'){const share=curlShare(r.lifts.filter(l=>l.direct),catalog);if(share)r.share=share;}
        rows.push(r);
    }
    const top=Math.max(1,...rows.map(r=>Math.max(r.sets,r.range?.max??0)));
    return {status:'cycle_review_ready',ok:audit.violations.length===0,
        weeks,maxTotal:Math.max(1,...weeks.map(x=>x.total)),selected:index,byHead,
        days:(w?.days??[]).map(d=>({day:Number(String(d.dayId).slice(1)),dayId:d.dayId,label:INTENT[d.intent]??d.intent,sets:d.sets,minutes:d.minutes,
            lifts:d.lifts.map(l=>({exerciseId:l.exerciseId,name:l.name,sets:l.sets,reps:l.reps,rir:l.rir,main:/_strength$/.test(l.role??'')}))})),
        muscles:rows,scale:top,
        notes:[...droppedNotes(dropped,catalog,plan),...weeklyFloorNotes(audit,plan),...gripPauseNotes(plan),...audit.violations.map(v=>({rule:v.rule,week:v.week??null,text:noteText(v)}))]};
}
// A method's second lift a session too short for both gave up (Haiden, Dec
// 27 2026: build the plan without it and say so).
function droppedNotes(dropped,catalog,plan){
    if(!Array.isArray(dropped)||!dropped.length)return [];
    const names=new Map(catalog.map(e=>[e.id,e.name??e.id])),intents=new Map((plan?.weeks?.[0]?.sessions??[]).map(s=>[s.dayId,s.intent]));
    return dropped.map(slot=>{const [dayId,exerciseId]=String(slot).split(':'),n=Number(String(dayId).slice(1));
        const day='Day '+n+(INTENT[intents.get(dayId)]?' ('+INTENT[intents.get(dayId)]+')':'');
        return {rule:'SECOND_LIFT_DROPPED',week:null,text:day+': no '+(names.get(exerciseId)??exerciseId)+'. The session is too short for it and the main lift, so the plan leaves it out.'};});
}

// Builder plans give each major muscle at least 4 weekly sets in a training
// block; a named method keeps its own lighter accessory work (Haiden, Dec 29).
// Either way the review says when a muscle gets fewer.
const FLOOR_MUSCLES=Object.freeze(['chest','lats','upper_back','quads','hamstrings','glutes','side_delts','rear_delts','biceps','triceps','calves']);
const FLOOR_PHASES=Object.freeze(['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','foundation']);
// A 2-set accessory takes about six minutes with its rests.
const ACCESSORY_MINUTES=6;
// A forearm focus with strength or peak blocks: their direct forearm work
// pauses (grip stays fresh for heavy pulls), which would otherwise read as a
// lost focus.
function gripPauseNotes(plan){
    const input=plan?.constructionRecipe?.input??plan?.construction?.input;
    if(input?.gripPause!=='on'||!['high','specialization','primary'].includes(plan?.preferences?.musclePriorities?.forearms))return [];
    if(!(plan.weeks??[]).some(w=>['strength_accumulation','intensification','peak'].includes(w.phase)))return [];
    return [{rule:'GRIP_PAUSE',week:null,text:'Forearm curls pause in the strength and peak blocks so your grip stays fresh for heavy pulls. Rows and curls still train your forearms, and forearm curls come back in the next building block.'}];
}
function weeklyFloorNotes(audit,plan){
    const split=plan?.preferences?.split,priorities=plan?.preferences?.musclePriorities??{};
    const group=m=>['lats','upper_back'].includes(m)?'back':m;
    const kept=m=>(priorities[group(m)]??'normal')!=='maintenance';
    const shortIn=w=>FLOOR_MUSCLES.filter(m=>kept(m)&&(w.muscles?.[m]?.sets??0)<3.95);
    const weeks=audit.weeks.map((w,i)=>({w,i})).filter(({w})=>FLOOR_PHASES.includes(w.phase)&&shortIn(w).length);
    if(!weeks.length)return [];
    const short=[...new Set(weeks.flatMap(({w})=>shortIn(w)))];
    const parts=short.slice(0,3).map(m=>LABEL[m]).concat(short.length>3?[(short.length-3)+' more']:[]);
    const names=parts.length>1?parts.slice(0,-1).join(', ')+' and '+parts.at(-1):parts[0];
    const policy=split?methodPolicyForSplit(split):null;
    if(policy?.mode==='pursuit_interpretation')return [{rule:'WEEKLY_FLOOR_SHORT',week:null,
        text:(publicSplitName(split)??policy.publicName)+' keeps its accessory work light, as the method is written, so '+names+' get under 4 sets a week.'}];
    // Time is the reason only where every day that trains a short muscle is
    // full; then a longer session adds the sets. Otherwise say no more than
    // what the plan shows (Dec 29: never point to a change that won't help).
    const full=({w,i})=>shortIn(w).every(m=>w.days.filter(d=>(DAY_INTENT_MUSCLES[d.intent]??[]).includes(group(m))).every(d=>{
        const cap=plan.weeks[i]?.constructionLimits?.days?.find(x=>x.dayId===d.dayId)?.maximumSeconds;
        return cap&&d.minutes!=null&&cap/60-d.minutes<ACCESSORY_MINUTES;}));
    return [{rule:'WEEKLY_FLOOR_SHORT',week:null,text:weeks.every(full)?
        names+' get under 4 sets a week: the days that train them have no time left. A longer session adds them.':
        names+' get under 4 sets a week in this plan.'}];
}
