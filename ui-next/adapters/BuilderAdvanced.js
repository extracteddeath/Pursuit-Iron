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

const CAP_MUSCLES=[['chest','Chest'],['back','Back'],['quads','Quads'],['hamstrings','Hamstrings'],['glutes','Glutes'],['side_delts','Side delts'],
    ['rear_delts','Rear delts'],['front_delts','Front delts'],['biceps','Biceps'],['triceps','Triceps'],['calves','Calves'],['core','Core']];
const DIRECT_MUSCLES=[['lats','Lats'],['upper_back','Upper back'],['traps','Traps'],['forearms','Forearms'],...CAP_MUSCLES];
const NEVER=[['good-morning','Good Morning'],['upright-row','Upright Row'],['dips-chest','Chest Dip'],['dips-tri','Triceps Dip'],['skullcrusher','Skull Crusher'],
    ['walking-lunge','Walking Lunge'],['leg_press','Leg Press'],['hip_thrust','Hip Thrust'],['nordic','Nordic Curl'],['sissy-squat','Sissy Squat']];

const ROWS=[
    ['Structure',[
        ['blockWeeks','Block length','weeks per block · named methods keep their own',['pick',[[null,'Goal default'],[4,'4 weeks'],[5,'5 weeks'],[6,'6 weeks'],[8,'8 weeks'],[10,'10 weeks']]]]]],
    ['Volume',[
        ['volumeApproach','Weekly volume','how many sets per muscle the engine aims for',['pick',[['minimalist','Lower'],['balanced','Balanced'],['high_volume','Higher']]]],
        ['weeklyVolumeRamp','Weekly ramp','fixed hypertrophy programs only',['pick',[['standard','Adds sets week to week'],['flat','Flat · same sets every week']]]],
        ['maximumAccessorySets','Sets per accessory','per session · fixed hypertrophy programs only',['pick',[[null,'Engine default'],[2,'Up to 2'],[3,'Up to 3'],[4,'Up to 4'],[5,'Up to 5'],[6,'Up to 6'],[8,'Up to 8']]]]]],
    ['Exercise selection',[
        ['barbellCap','Barbell lifts per session','keeps sessions recoverable',['step',0,6]],
        ['allowBodyweight','Bodyweight exercises','pull-ups, dips, push-ups',['sw']],
        ['allowTricepsOnLower','Triceps on lower days','balances upper-day time',['sw']]]],
    ['Loading',[
        ['strengthStyle','Main-lift loading','for strength-role lifts',['pick',[['top_backoff','Top set + back-off'],['straight_curve','Straight sets']]]]]],
    ['Sessions',[
        ['includeWarmups','Warm-up sets','generated before the first working set',['sw']],
        ['allowSupersets','Supersets','lets the engine pair compatible lifts',['sw']],
        ['automaticPairing','Automatic pairing','when supersets are on',['pick',[['none','Off · you choose'],['superset','Supersets'],['ordered_sequence','Ordered sequence']]]],
        ['readinessMode','Readiness review','uses recent logged training; never changes loads automatically',['pick',[['off','Off'],['advisory','Advisory'],['review','Review before starting']]]],
        ['liveAdjustmentEnabled','Live target review','suggests a change mid-workout when a set misses; you approve',['sw']],
        ['adaptiveRestEnabled','Adaptive rest review','suggests longer or shorter rest from your sets; you approve',['sw']]]],
    ['Direct reference minimums · up to 4 muscles',DIRECT_MUSCLES.map(([m,t])=>['min:'+m,t,'reference minimum · phase-scaled, not a guaranteed weekly total',['step',0,20]])],
    // excludedExerciseIds: the engine never programs these (a builder choice, kept on the plan's preferences).
    ['Never suggest',NEVER.map(([id,t])=>['ex:'+id,t,'never programmed in this plan',['sw']])],
    // directSessionCaps: at most 4 muscles, 2–20 direct sets each; fixed hypertrophy programs only.
    ['Session caps · up to 4 muscles',CAP_MUSCLES.map(([m,t])=>['cap:'+m,t,'most direct sets in one session',['step',0,20]])]
];

export class BuilderAdvancedAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={v:{...builderDraft.adv}};}
    putMinimum(m,n){
        const v={...this.state.v},mins={...(v.directMinimumSets??{})};
        if(n<2)delete mins[m];else{if(!(m in mins)&&Object.keys(mins).length>=4){this.setState({minimumFull:m});return;}mins[m]=n;}
        this.put('directMinimumSets',Object.keys(mins).length?mins:undefined);this.setState({minimumFull:null});
    }
    putCap(m,n){
        const v={...this.state.v},caps={...(v.directSessionCaps??{})};
        if(n<2)delete caps[m];else{if(!(m in caps)&&Object.keys(caps).length>=4){this.setState({capFull:m});return;}caps[m]=n;}
        if(Object.keys(caps).length)v.directSessionCaps=caps;else delete v.directSessionCaps;
        builderDraft.adv=v;this.session.invalidatePlanSettingsReview?.();if(builderDraft.state)builderDraft.state={...builderDraft.state,review:null};this.setState({v,capFull:null});
    }
    put(id,x){if(id==='equipment')builderDraft.equip=null;const v={...this.state.v};if(x===ADV_DEFAULTS[id]||x===undefined)delete v[id];else v[id]=x;builderDraft.adv=v;
        this.session.invalidatePlanSettingsReview?.();
        // A changed setting invalidates any review already shown.
        if(builderDraft.state)builderDraft.state={...builderDraft.state,review:null};
        this.setState({v});}
    renderVals(){
        const S=this.state;
        const sw=on=>({on:on?'true':'false',track:on?'var(--p)':'var(--schh)',bord:on?'none':'inset 0 0 0 2px var(--ol)',thumb:on?'var(--op)':'var(--ol)',size:on?'24px':'16px',x:on?'24px':'8px'});
        const n=Object.keys(S.v).length;
        return {
            secs:ROWS.map(([t,rows])=>({t,rows:rows.map(([id,name,d,[kind,...o]])=>{
                if(id.startsWith('min:')){const m=id.slice(4),c=S.v.directMinimumSets?.[m]??0;
                    return {t:name,d:S.minimumFull===m?'Up to 4 muscles · clear another first':c?d:'Reference default',mod:!!c,isStep:true,isSw:false,isPick:false,val:c?String(c):'Default',
                        dn:()=>this.putMinimum(m,c<=2?0:c-1),up:()=>this.putMinimum(m,c?Math.min(20,c+1):2),sw:sw(false),swDisp:'none',flip:()=>{},cycle:()=>{}};}
                if(id.startsWith('cap:')){const m=id.slice(4),c=S.v.directSessionCaps?.[m]??0;
                    return {t:name,d:S.capFull===m?'Up to 4 muscles · set another to Off first':c?d:'no cap',mod:!!c,isStep:true,isSw:false,isPick:false,val:c?String(c):'Off',
                        dn:()=>this.putCap(m,c<=2?0:c-1),up:()=>this.putCap(m,c?Math.min(20,c+1):8),sw:sw(false),swDisp:'none',flip:()=>{},cycle:()=>{}};}
                if(id.startsWith('ex:')){const x=id.slice(3),on=(S.v.excludedExerciseIds??[]).includes(x);
                    return {t:name,d:on?d:'may be programmed',mod:on,isStep:false,isSw:true,isPick:false,val:'',dn:()=>{},up:()=>{},sw:sw(on),swDisp:'flex',
                        flip:()=>{const l=(S.v.excludedExerciseIds??[]).filter(y=>y!==x);this.put('excludedExerciseIds',on?(l.length?l:undefined):[...l,x]);},cycle:()=>{}};}
                const cur=id in S.v?S.v[id]:ADV_DEFAULTS[id],mod=id in S.v;
                const opts=kind==='pick'?o[0]:null,label=opts?(opts.find(x=>x[0]===cur)?.[1]??String(cur)):String(cur);
                return {t:name,d,mod,isStep:kind==='step',isSw:kind==='sw',isPick:kind==='pick',val:label,
                    dn:()=>kind==='step'&&this.put(id,Math.max(o[0],cur-1)),up:()=>kind==='step'&&this.put(id,Math.min(o[1],cur+1)),
                    sw:sw(!!cur),swDisp:kind==='sw'?'flex':'none',flip:()=>kind==='sw'&&this.put(id,!cur),
                    cycle:()=>{if(!opts)return;const i=opts.findIndex(x=>x[0]===cur);this.put(id,opts[(i+1)%opts.length][0]);}};
            })})),
            nMod:n?'('+n+')':'',reset:()=>{builderDraft.adv={};if(builderDraft.state)builderDraft.state={...builderDraft.state,review:null};this.session.invalidatePlanSettingsReview?.();this.setState({v:{}});}
        };
    }
}
