// Main lifts for strength and powerbuilding programs: which of squat, bench,
// deadlift and overhead press run as main lifts, how often, and on which days.
// Same rules as the web builder's Strength lifts step
// (ui-next/models/strength-lifts.mjs). Without main lifts the engine has no
// exact lift to load heavily, so strength and peak blocks keep 8-rep work.
import {builderDays} from './browser-builder-choices.mjs';

export const LIFTS=Object.freeze([
    {key:'bench',name:'Bench press',main:'barbell_bench',extra:[['barbell_bench','Flat'],['inc-bb-bench','Incline'],['cgbp','Close-grip']],
        fits:['full','upper','push','chest','torso','chest_back']},
    {key:'squat',name:'Squat',main:'back_squat',extra:[['back_squat','Back'],['front-squat','Front'],['box-squat','Box']],
        fits:['full','lower','legs','limbs']},
    {key:'deadlift',name:'Deadlift',main:'conventional_deadlift',extra:[['conventional_deadlift','Conventional'],['sumo-dl','Sumo'],['rdl','Romanian']],
        fits:['full','lower','legs','limbs','glute']},
    {key:'ohp',name:'Overhead press',main:'barbell_ohp',extra:[['barbell_ohp','Standing'],['seated-ohp','Seated'],['machine_ohp','Machine']],
        fits:['full','upper','push','shoulders','torso','shoulders_arms']}
]);
// Sets of the first exposure by importance; later exposures are lighter.
export const IMPORTANCE=Object.freeze([['priority','Priority',4],['normal','Normal',3],['maintain','Maintain',2]]);
export const defaultLift=()=>({on:false,imp:'normal',n:1,variant:0});
// Strength and Powerbuilding goals start with squat, bench (twice where two
// days fit) and deadlift switched on, as the original generator always
// chose main lifts. Without them the engine has no exact anchor to load
// heavily, so strength and peak blocks kept 8-rep machine work. Hypertrophy
// starts with none. Any edit on the Strength lifts screen replaces this.
// Squat and deadlift share a day only when it has an hour or more; in
// shorter sessions two heavy barbell lifts on one day do not fit.
export function defaultLifts(goal,split,count,minutes=60){
    if(!(goal>0))return null;
    const days=builderDays(split,count),fit=l=>days.filter(d=>l.fits.includes(d.intent)).length;
    const shared=fit(LIFTS[1])<2&&minutes<60;
    const want={squat:1,bench:2,deadlift:shared?0:1};
    return Object.fromEntries(LIFTS.map(l=>{const n=Math.min(want[l.key]??0,fit(l));
        return [l.key,{...defaultLift(),...(n?{on:true,n}:{})}];}));
}
// Returns {anchors, days:[{id,intent}], byLift:{key:[dayId…]}, refused:[{key,reason}]}.
export function placeLifts(split,count,lifts){
    const days=builderDays(split,count),load=Object.fromEntries(days.map(d=>[d.id,0])),anchors=[],byLift={},refused=[];
    const used=new Set();
    // Most constrained first (fewest fitting days), then the more important.
    const order=LIFTS.filter(l=>lifts?.[l.key]?.on).sort((a,b)=>
        days.filter(d=>a.fits.includes(d.intent)).length-days.filter(d=>b.fits.includes(d.intent)).length||
        IMPORTANCE.findIndex(x=>x[0]===lifts[a.key].imp)-IMPORTANCE.findIndex(x=>x[0]===lifts[b.key].imp));
    for(const l of order){
        const c=lifts[l.key],fit=days.filter(d=>l.fits.includes(d.intent));
        if(fit.length<c.n){refused.push({key:l.key,reason:fit.length?'only '+fit.length+' fitting day'+(fit.length===1?'':'s'):'no day for it'});continue;}
        // Choose the n fitting days that are most evenly spread, then least loaded.
        const idx=d=>days.findIndex(x=>x.id===d.id),best=pickSpread(fit,c.n,days.length,idx,d=>load[d.id]);
        const sets=IMPORTANCE.find(x=>x[0]===c.imp)[2];
        const ids=[];
        best.forEach((d,i)=>{const exerciseId=i===0?l.main:l.extra[c.variant]?.[0]??l.main;
            if(used.has(d.id+':'+exerciseId))return;used.add(d.id+':'+exerciseId);
            anchors.push({dayId:d.id,exerciseId,sets:i===0?sets:Math.max(2,sets-1),role:i===0?'primary_strength':'secondary_strength'});
            load[d.id]++;ids.push(d.id);});
        byLift[l.key]=ids;
    }
    return {anchors,days,byLift,refused};
}
function pickSpread(fit,n,len,idx,load){
    if(n===1)return [fit.slice().sort((a,b)=>load(a)-load(b)||idx(a)-idx(b))[0]];
    let best=null,score=-1;
    const rec=(start,pick)=>{
        if(pick.length===n){
            const p=pick.map(idx),gaps=p.map((x,i)=>((p[(i+1)%n]-x+len)%len)||len),s=Math.min(...gaps)*100-pick.reduce((t,d)=>t+load(d),0);
            if(s>score){score=s;best=pick.slice();}return;}
        for(let i=start;i<fit.length;i++)rec(i+1,[...pick,fit[i]]);
    };
    rec(0,[]);return best;
}
// Default lifts the athlete never picked: without those this gym can't do, and
// no more barbell lifts on a day than allowed (the most important stay).
export function fittingAnchors(anchors,barbellCap,catalog,eligible){
    const byId=new Map(catalog.map(e=>[e.id,e])),bars={};
    return anchors.filter(a=>{
        const ex=byId.get(a.exerciseId);if(!ex||!eligible(ex))return false;
        if(!ex.flags.barbell)return true;
        if((bars[a.dayId]??0)>=barbellCap)return false;
        bars[a.dayId]=(bars[a.dayId]??0)+1;return true;
    });
}
// The default main lifts a host's builder gets for its goal, as anchors: only
// lifts this gym can do, and no more barbell lifts on a day than allowed (the
// most important stay). Empty for a hypertrophy goal.
export function defaultMainLifts(q,catalog,eligible){
    if(!['strength','powerbuilding'].includes(q.mainLifts))return [];
    return fittingAnchors(placeLifts(q.split,q.count,defaultLifts(1,q.split,q.count,q.minutes)).anchors,q.barbellCap,catalog,eligible);
}
