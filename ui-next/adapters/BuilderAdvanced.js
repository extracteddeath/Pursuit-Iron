// Advanced builder settings — board BuilderAdvanced (+ Tablet). Every row is
// a real normalizeBuilderChoices field; nothing here is decorative. Values
// live in the shared builder draft and reach the engine when the Builder's
// review step runs reviewCreatePlan, so the review shows their effect.
// The prototype's rows with no engine field (deload cadence, rep ranges by
// role, RIR ramp, variety) are left out until the engine exposes them
// (ENGINE-HANDOFF 21). Weekly ramp and the accessory set cap are real but
// limited to fixed hypertrophy programs; the review explains a refusal.
import {Adapter} from '../board.js';
import {builderDraft,ADV_DEFAULTS,EQUIPMENT_PRESETS} from '../models/builder-draft.mjs';

const ROWS=[
    ['Structure',[
        ['blockWeeks','Block length','weeks per block · named methods keep their own',['pick',[[null,'Goal default'],[4,'4 weeks'],[5,'5 weeks'],[6,'6 weeks'],[8,'8 weeks'],[10,'10 weeks']]]]]],
    ['Volume',[
        ['volumeApproach','Weekly volume','how many sets per muscle the engine aims for',['pick',[['minimalist','Lower'],['balanced','Balanced'],['high_volume','Higher']]]],
        ['weeklyVolumeRamp','Weekly ramp','fixed hypertrophy programs only',['pick',[['standard','Adds sets week to week'],['flat','Flat · same sets every week']]]],
        ['maximumAccessorySets','Sets per accessory','per session · fixed hypertrophy programs only',['pick',[[null,'Engine default'],[2,'Up to 2'],[3,'Up to 3'],[4,'Up to 4'],[5,'Up to 5'],[6,'Up to 6'],[8,'Up to 8']]]]]],
    ['Exercise selection',[
        ['equipment','Equipment','what the engine may program',['pick',Object.entries(EQUIPMENT_PRESETS).map(([k,v])=>[k,v.label])]],
        ['barbellCap','Barbell lifts per session','keeps sessions recoverable',['step',0,6]],
        ['allowBodyweight','Bodyweight exercises','pull-ups, dips, push-ups',['sw']],
        ['allowTricepsOnLower','Triceps on lower days','balances upper-day time',['sw']]]],
    ['Loading',[
        ['strengthStyle','Main-lift loading','for strength-role lifts',['pick',[['top_backoff','Top set + back-off'],['straight_curve','Straight sets']]]]]],
    ['Sessions',[
        ['includeWarmups','Warm-up sets','generated before the first working set',['sw']],
        ['allowSupersets','Supersets','lets the engine pair compatible lifts',['sw']],
        ['automaticPairing','Automatic pairing','when supersets are on',['pick',[['none','Off · you choose'],['superset','Supersets'],['ordered_sequence','Ordered sequence']]]],
        ['liveAdjustmentEnabled','Live target review','suggests a change mid-workout when a set misses; you approve',['sw']],
        ['adaptiveRestEnabled','Adaptive rest review','suggests longer or shorter rest from your sets; you approve',['sw']]]]
];

export class BuilderAdvancedAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={v:{...builderDraft.adv}};}
    put(id,x){const v={...this.state.v};if(x===ADV_DEFAULTS[id])delete v[id];else v[id]=x;builderDraft.adv=v;
        // A changed setting invalidates any review already shown.
        if(builderDraft.state)builderDraft.state={...builderDraft.state,review:null};
        this.setState({v});}
    renderVals(){
        const S=this.state;
        const sw=on=>({on:on?'true':'false',track:on?'var(--p)':'var(--schh)',bord:on?'none':'inset 0 0 0 2px var(--ol)',thumb:on?'var(--op)':'var(--ol)',size:on?'24px':'16px',x:on?'24px':'8px'});
        const n=Object.keys(S.v).length;
        return {
            secs:ROWS.map(([t,rows])=>({t,rows:rows.map(([id,name,d,[kind,...o]])=>{
                const cur=id in S.v?S.v[id]:ADV_DEFAULTS[id],mod=id in S.v;
                const opts=kind==='pick'?o[0]:null,label=opts?(opts.find(x=>x[0]===cur)?.[1]??String(cur)):String(cur);
                return {t:name,d,mod,isStep:kind==='step',isSw:kind==='sw',isPick:kind==='pick',val:label,
                    dn:()=>kind==='step'&&this.put(id,Math.max(o[0],cur-1)),up:()=>kind==='step'&&this.put(id,Math.min(o[1],cur+1)),
                    sw:sw(!!cur),swDisp:kind==='sw'?'flex':'none',flip:()=>kind==='sw'&&this.put(id,!cur),
                    cycle:()=>{if(!opts)return;const i=opts.findIndex(x=>x[0]===cur);this.put(id,opts[(i+1)%opts.length][0]);}};
            })})),
            nMod:n?'('+n+')':'',reset:()=>{builderDraft.adv={};this.setState({v:{}});}
        };
    }
}
