// Presentation intent only. No proposal, review, approval or training data.
// Separate from the classic builder record, scoped to verified engine authority.
import {BUILDER_EQUIPMENT,BUILDER_SPLITS,BUILDER_MUSCLES} from '../../rewrite-engine/browser-builder-choices.mjs';
import {LIFTS} from './strength-lifts.mjs';
import {ALL_GEAR} from './gear.mjs';
export const DEFINITIVE_DRAFT_KEY='pi:definitive-builder-intent:v1';
const blank=()=>({state:null,adv:{},lifts:null,equip:null,blocks:null});
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
const keys=(v,allowed)=>record(v)&&Object.keys(v).every(k=>allowed.includes(k));
const enumOf=(...values)=>v=>values.includes(v);
const bool=v=>typeof v==='boolean';
const id=v=>typeof v==='string'&&v.length>0&&v.length<=160&&!/[\x00-\x1f]/.test(v);
const distinct=(a,check,max)=>Array.isArray(a)&&a.length<=max&&new Set(a).size===a.length&&a.every(check);
const ADV={strengthBarbellCap:v=>v===null||int(v,0,12),gripPause:bool,amplifiers:bool,lightWeeks:bool,spreadSessions:bool,forearmsOnLower:bool,rotate:bool,strengthBlock:enumOf('straight_curve','top_backoff'),peakBlock:enumOf('straight_curve','top_backoff'),intenseBlock:enumOf('straight_curve','top_backoff'),blockWeeks:v=>v===null||int(v,2,12),volumeApproach:enumOf('minimalist','balanced','high_volume'),
    barbellCap:v=>int(v,0,12),allowSupersets:bool,automaticPairing:enumOf('none','ordered_sequence','superset'),
    allowBodyweight:bool,allowTricepsOnLower:bool,strengthStyle:enumOf('top_backoff','straight_curve'),includeWarmups:bool,
    equipment:enumOf('full','standard','home','dumbbell'),weeklyVolumeRamp:enumOf('standard','flat'),
    maximumAccessorySets:v=>v===null||int(v,2,8),liveAdjustmentEnabled:bool,lighterLoadsEnabled:bool,adaptiveRestEnabled:bool,
    readinessMode:enumOf('off','advisory','review'),directMinimumSets:v=>record(v)&&Object.keys(v).length>=1&&Object.keys(v).length<=4&&
        Object.entries(v).every(([k,n])=>[...BUILDER_MUSCLES,'lats','upper_back'].includes(k)&&int(n,2,20)),
    excludedExerciseIds:v=>distinct(v,id,100),directSessionCaps:v=>record(v)&&Object.keys(v).length<=4&&Object.entries(v).every(([k,n])=>BUILDER_MUSCLES.includes(k)&&int(n,2,20))};
const PHASES=['foundation','hypertrophy_accumulation','mixed_accumulation','strength_accumulation','intensification','peak','maintenance'];
export function copyDefinitiveIntent(d){
    if(!keys(d,['state','adv','lifts','equip','blocks','liftSwaps'])||!record(d.state))return null;
    // Lifts swapped on the review step (Dec 27): made when the program is built.
    const swaps=d.liftSwaps??[];
    if(!Array.isArray(swaps)||swaps.length>32||!swaps.every(q=>keys(q,['dayId','slotId','exerciseId','sourceExerciseId'])&&(q.sourceExerciseId===undefined||id(q.sourceExerciseId))&&id(q.dayId)&&id(q.slotId)&&id(q.exerciseId)))return null;
    const {step,kind,goal,exp,days,len,split}=d.state;
    // A draft from before abs, obliques and serratus were apart said "core".
    const {core,...parts}=record(d.state.mus)?d.state.mus:{};
    const mus=!record(d.state.mus)?d.state.mus:core===undefined?parts:{abs:core,...parts};
    if(d.state.selectionSeed!==undefined&&!int(d.state.selectionSeed,0,0xffffffff))return null;
    if(!int(step,0,5)||!int(kind,0,2)||!int(goal,0,2)||!int(exp,0,2)||!int(days,2,6)||
        !int(len,20,240)||len%5!==0||!Object.hasOwn(BUILDER_SPLITS,split)||split==='custom'||!BUILDER_SPLITS[split].includes(days)||
        !record(mus)||!Object.entries(mus).every(([k,n])=>BUILDER_MUSCLES.includes(k)&&int(n,0,2)))return null;
    if(!keys(d.adv,Object.keys(ADV))||!Object.entries(d.adv).every(([k,v])=>ADV[k](v)))return null;
    if(d.lifts!==null&&(!keys(d.lifts,LIFTS.map(l=>l.key))||!Object.entries(d.lifts).every(([k,v])=>keys(v,['on','imp','n','variant','first'])&&(v.first===undefined||int(v.first,0,LIFTS.find(l=>l.key===k).extra.length-1))&&
        bool(v.on)&&['priority','normal','maintain'].includes(v.imp)&&int(v.n,1,3)&&int(v.variant,0,LIFTS.find(l=>l.key===k).extra.length-1))))return null;
    if(d.equip!==null&&(!keys(d.equip,['source','key','label','list','gear'])||!['gym','custom'].includes(d.equip.source)||
        !id(d.equip.key)||!id(d.equip.label)||!distinct(d.equip.list,x=>BUILDER_EQUIPMENT.includes(x),BUILDER_EQUIPMENT.length)||
        d.equip.gear!==undefined&&!distinct(d.equip.gear,x=>ALL_GEAR.includes(x),ALL_GEAR.length)))return null;
    if(d.blocks!==null&&(!Array.isArray(d.blocks)||!int(d.blocks.length,1,8)||!d.blocks.every(b=>keys(b,['phase','weeks','deload','maximumAccessorySets','strengthStyle'])&&
        (b.strengthStyle===undefined||['top_backoff','straight_curve'].includes(b.strengthStyle))&&PHASES.includes(b.phase)&&int(b.weeks,2,12)&&bool(b.deload)&&
        (!Object.hasOwn(b,'maximumAccessorySets')||b.maximumAccessorySets===null||int(b.maximumAccessorySets,2,8)))))return null;
    // Only whitelisted fields are serialized. Review/msg may exist in live
    // state but never survive a reload. Construction still needs fresh review.
    return JSON.parse(JSON.stringify({state:{step,kind,goal,exp,days,len,split,mus,selectionSeed:d.state.selectionSeed,...(d.state.quick===true?{quick:true}:{}),...(d.state.exact===true?{exact:true}:{}),...(d.state.splitPicked===true?{splitPicked:true}:{}),...(d.state.fromSetup===true?{fromSetup:true}:{})},adv:d.adv,lifts:d.lifts,equip:d.equip,blocks:d.blocks,...(swaps.length?{liftSwaps:swaps}:{})}));
}
export function openDefinitiveDraftStore({scope,storage,guard=()=>true}={}){
    const permitted=()=>typeof scope==='string'&&scope.length>0&&scope.length<=256&&guard()===true;
    return {
        read(){try{
            if(!permitted())return null;
            const raw=storage.getItem(DEFINITIVE_DRAFT_KEY);
            if(!raw||raw.length>50000)return null;
            const value=JSON.parse(raw);
            return value.version===1&&value.scope===scope?copyDefinitiveIntent(value.intent):null;
        }catch{return null;}},
        write(d){try{
            if(!permitted())return false;
            if(d===null){const raw=storage.getItem(DEFINITIVE_DRAFT_KEY);
                if(raw&&JSON.parse(raw).scope===scope)storage.removeItem(DEFINITIVE_DRAFT_KEY);return true;}
            const intent=copyDefinitiveIntent(d);
            if(!intent)return false;
            const raw=JSON.stringify({version:1,scope,intent});
            if(raw.length>50000)return false;
            storage.setItem(DEFINITIVE_DRAFT_KEY,raw);return true;
        }catch{return false;}}
    };
}
export function createDefinitiveDraftState(){
    const target=blank();let store=null;
    const save=()=>{if(store&&target.state)store.write(target);};
    const draft=new Proxy(target,{set(obj,key,value){
        // liftSwaps is kept only while the draft has some.
        if(!Object.hasOwn(obj,key)&&key!=='liftSwaps')return false;
        obj[key]=value;save();return true;
    }});
    return {draft,configure(next){
        store=next??null;delete target.liftSwaps;Object.assign(target,blank(),store?.read()??{});
        if(target.state)target.state={...target.state,review:null,msg:''};
        return !!target.state;
    },reset(){delete target.liftSwaps;Object.assign(target,blank());store?.write(null);}};
}
