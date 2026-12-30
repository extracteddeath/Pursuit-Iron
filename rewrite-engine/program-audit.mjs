import {flexibleCurlGoal} from './curl-bias.mjs';
// Program audit (shared engine): checks a whole constructed plan against one
// set of rules, every day, every week, every block and the cycle together.
// It recomputes doses from the plan's rows and the catalog and does not read
// the engine's own ledgers, so it is an independent check of what was built.
// The same numbers feed the review screen (weekly sets, sets by muscle, the
// lifts behind each muscle), so what is reviewed is what was checked.
//
// Weekly sets per muscle = sets × catalog credit (1 for the target muscle,
// 0.5 for a secondary, 0.25 for a minor), the convention of the
// dose-response literature (Schoenfeld 2017; Pelland 2024). "Direct" counts
// only sets where the muscle is the lift's primary target.

// Weekly sets per muscle in a building (hypertrophy) week, by experience.
export const AUDIT_BANDS=Object.freeze({
    novice:Object.freeze({min:4,target:8,max:12}),
    intermediate:Object.freeze({min:6,target:10,max:16}),
    advanced:Object.freeze({min:6,target:12,max:20})
});
// Volume relative to a building week, by phase.
export const PHASE_VOLUME=Object.freeze({
    foundation:.8,hypertrophy_accumulation:1,mixed_accumulation:.95,strength_accumulation:.5,
    intensification:.45,peak:.3,maintenance:.5,recovery:.4
});
const FOCUS=new Set(['high','specialization','primary']);
const APPROACH=Object.freeze({minimalist:.75,balanced:1,high_volume:1.2});
const PRIORITY=Object.freeze({maintenance:.65,normal:1,high:1.2,specialization:1.35,primary:1.45});
// Muscles every program trains, with or without focus.
const OPTIONAL_MUSCLES=Object.freeze(['traps','forearms','adductors','abductors','neck','lower_back']);
export const MAJOR=Object.freeze(['chest','back','quads','hamstrings','glutes','side_delts','rear_delts','biceps','triceps','calves']);
// Trained directly whenever there is time; never only through compounds.
const DIRECT_REQUIRED=Object.freeze(['biceps','triceps','side_delts','rear_delts','calves']);
export const AUDIT_MUSCLES=Object.freeze(['chest','back','lats','upper_back','lower_back','front_delts','side_delts','rear_delts',
    'biceps','triceps','forearms','traps','quads','hamstrings','glutes','calves','core','adductors','abductors','neck']);
const PATTERN_TEST={
    press:x=>x.flags?.compound&&['horizontal_press','vertical_press'].includes(x.movementFamily),
    horizontal_press:x=>x.flags?.compound&&x.movementFamily==='horizontal_press',
    vertical_press:x=>x.flags?.compound&&x.movementFamily==='vertical_press',
    row:x=>x.flags?.compound&&x.movementFamily==='horizontal_pull',
    vertical_pull:x=>x.flags?.compound&&x.movementFamily==='vertical_pull',
    pull:x=>x.flags?.compound&&['horizontal_pull','vertical_pull'].includes(x.movementFamily),
    upper:x=>x.flags?.compound&&['horizontal_press','vertical_press','horizontal_pull','vertical_pull'].includes(x.movementFamily),
    squat:x=>['squat','leg_press'].includes(x.movementFamily),
    hamstrings:x=>['hip_hinge','knee_flexion'].includes(x.movementFamily)&&(x.muscles?.hamstrings?.credit??0)>=.5,
    lower:x=>['squat','leg_press','hip_hinge'].includes(x.movementFamily)&&x.flags?.compound,
};
const DAY_PATTERNS={push:['horizontal_press'],chest:['horizontal_press'],shoulders:['vertical_press'],pull:['row','vertical_pull'],back_day:['row','vertical_pull'],
    upper:['horizontal_press','pull'],torso:['horizontal_press','pull'],chest_back:['horizontal_press','pull'],
    legs:['squat','hamstrings'],lower:['squat','hamstrings'],limbs:['squat','hamstrings'],full:['press','pull','lower']};
const BUILDING=new Set(['foundation','hypertrophy_accumulation','mixed_accumulation','strength_accumulation']);
const requiredPatterns=(intent,fullDays)=>intent==='full'&&fullDays>=4?['upper','lower']:DAY_PATTERNS[intent]??[];

// A sufficient reason to refuse a preview, never a guarantee of fit.
// Skip pairing, optional secondary lifts and any gym-unavailable patterns.
export function builderTimeConflict({choices,normalized},catalog){
    const {days,phases}=normalized.input,phase=phases[0];
    if(choices.allowSupersets!==false||choices.automaticPairing&&choices.automaticPairing!=='none'||
        !BUILDING.has(phase?.phase)||phase.pairs?.length)return null;
    const fullDays=days.filter(d=>d.intent==='full').length;
    const gear=new Set(choices.equipment),excluded=new Set(choices.excludedExerciseIds);
    for(const day of days){
        const anchors=phase.anchors.filter(a=>a.dayId===day.id);
        const primary=anchors.filter(a=>!a.role||a.role==='primary_strength');
        let seconds=day.overheadSeconds;
        for(const a of primary)seconds+=minimumVisitSeconds(true,true,a.sets,
            a.restSeconds??roleRestSeconds('primary_strength',phase.phase));
        if(!anchors.length){
            const needs=requiredPatterns(day.intent,fullDays);
            // All required patterns on these days are distinct families.
            // Even three bilateral compounds fit most caps. Avoid catalog
            // scanning when this lower-bound test cannot disqualify a day.
            const cost=compound=>minimumVisitSeconds(false,compound,2,
                roleRestSeconds(compound?'hypertrophy_compound':'hypertrophy_isolation',phase.phase));
            if(seconds+needs.length*cost(true)<=day.maximumSeconds)continue;
            for(const need of needs){
                let least=Infinity;
                for(const ex of catalog)if(PATTERN_TEST[need](ex)&&catalogExerciseEligible(ex,gear,choices.allowBodyweight,excluded))
                    least=Math.min(least,cost(ex.flags.compound));
                if(Number.isFinite(least))seconds+=least;
            }
        }
        if(seconds>day.maximumSeconds)return {reason:primary.length?'PRIMARY_LIFTS_OVER_CAP':'REQUIRED_PATTERNS_OVER_CAP',
            dayId:day.id,minimumSeconds:seconds,maximumSeconds:day.maximumSeconds,
            hint:'Day '+day.id.slice(1)+' needs at least '+Math.ceil(seconds/60)+' minutes for '+
                (primary.length?'mandatory main lifts':'required movements')+' and overhead. Try a different split or review the cap.'};
    }
    return null;
}
// Lower bound for the unpaired two-day retry only. The six reserved
// compounds can double as direct work. Count only distinct additional
// visits, giving every possible overlap the benefit of the doubt.
export function compactWeekMayFit(input){
    const phase=input.phases[0].phase;
    const cost=compound=>minimumVisitSeconds(false,compound,2,
        roleRestSeconds(compound?'hypertrophy_compound':'hypertrophy_isolation',phase));
    const budget=input.days.reduce((n,d)=>n+d.maximumSeconds-d.overheadSeconds,0);
    if(budget>=6*cost(true)+7*cost(false))return true;
    const excluded=new Set(input.excludedExerciseIds),gear=new Set(input.equipment);
    const required=new Set(DIRECT_REQUIRED.filter(m=>muscleRange(input.athlete,phase,m)));
    for(const ex of input.catalog){
        if(!catalogExerciseEligible(ex,gear,input.allowBodyweight,excluded))continue;
        const direct=[...required].filter(m=>ex.muscles[m]?.role==='primary');
        if(direct.length>1)return true;
        if(ex.flags.compound&&['horizontal_press','horizontal_pull','squat','hip_hinge'].includes(ex.movementFamily))
            required.delete(direct[0]);
    }
    const visits=[...required].reduce((n,m)=>n+(['biceps','triceps'].includes(m)?2:1),0);
    return budget>=6*cost(true)+visits*cost(false);
}
// Explain the cost of a like-for-like fly to press swap without
// claiming that this is the minimum duration for a different roster.
export function pressSwapConflict(plan,issue,catalog){
    if(issue.rule!=='DAY_MISSING_PATTERN'||!['press','horizontal_press'].includes(issue.pattern)||
        plan.preferences?.allowSupersets!==false)return null;
    const week=plan.weeks[issue.week-1],day=week?.sessions.find(d=>d.dayId===issue.dayId);
    const time=week?.audit.days.find(d=>d.dayId===issue.dayId);
    const fly=day?.exercises.find(e=>catalog.some(x=>x.id===e.exerciseId&&x.movementFamily==='chest_adduction'&&
        !x.flags.compound&&x.muscles.chest?.credit===1));
    if(!fly||!time||time.savedSeconds||fly.prescription?.advancedTechnique)return null;
    const p=plan.preferences,gear=new Set(p.equipment),excluded=new Set(p.excludedExerciseIds);
    if(!catalog.some(e=>PATTERN_TEST.horizontal_press(e)&&!e.flags.barbell&&e.muscles.chest?.credit===1&&
        catalogExerciseEligible(e,gear,p.allowBodyweight,excluded)))return null;
    const old=fly.setupSeconds+fly.activeSeconds*fly.sets+(fly.sets-1)*fly.prescription.restSeconds;
    const replacement=minimumVisitSeconds(false,true,fly.sets,roleRestSeconds('hypertrophy_compound',week.phase));
    const remaining=p.minutes*60-time.seconds,over=replacement-old-remaining;
    if(!(over>0&&remaining>=0))return null;
    return {remainingSeconds:remaining,minimumOverrunSeconds:over,
        hint:'Day '+issue.dayId.slice(1)+' has '+remaining+' seconds left. Replacing the fly with the same number of press sets would exceed the cap by at least '+over+' seconds.'};
}
const LIMITS=Object.freeze({setsPerLift:5,strengthSetsPerLift:6,musclePerSession:10,sameFamilyPerDay:3,
    pushPull:[2/3,1.5],quadHam:[.5,2],dayRatio:2});
const r1=n=>Math.round(n*10)/10;
import {roleRestSeconds} from './prescription-policy.mjs';
import {DAY_INTENT_MUSCLES,SESSION_CAP_MUSCLES,minimumVisitSeconds} from './automatic-intent.mjs';
import {regionalCredit,catalogExerciseEligible,displayName} from './catalog-contract.mjs';
// A plan the engine built below the reference minimums (its days can't hold
// them) is judged on a fair share: each muscle at least this part of the
// engine's common share of its minimum.
const FAIR_SHARE_SLACK=.9,TAPER_RATIO=.75;
const SMALL_RANGE={front_delts:0,core:.4,traps:.6,forearms:.6,neck:.5};

// One lift's credit to each muscle; back also counts toward its regions.
function credits(ex){
    const out=[];
    for(const [m,v] of Object.entries(ex?.muscles??{})){
        const credit=Math.min(1,v?.credit??0);if(!(credit>0))continue;
        out.push({muscle:m,credit,primary:v.role==='primary'});
        // Back's regions as the engine credits them: a pulldown is all lats
        // and some upper back, a row the other way round.
        if(m==='back')for(const region of ['lats','upper_back']){const c=regionalCredit(ex,region);
            if(c>0)out.push({muscle:region,credit:c,primary:v.role==='primary'&&c>=1});}
    }
    return out;
}

// Weekly sets by muscle for one week, with the lifts behind each number.
export function weekDose(week,catalog){
    const byId=new Map(catalog.map(e=>[e.id,e])),muscles={};
    const get=m=>muscles[m]??=({sets:0,direct:0,days:new Set(),directDays:new Set(),lifts:[]});
    for(const s of week.sessions??[])for(const e of s.exercises??[]){
        const ex=byId.get(e.exerciseId);
        for(const c of credits(ex)){
            const m=get(c.muscle);
            m.sets+=e.sets*c.credit;if(c.primary)m.direct+=e.sets;
            if(c.credit>=.5)m.days.add(s.dayId);if(c.primary)m.directDays.add(s.dayId);
            m.lifts.push({exerciseId:e.exerciseId,name:ex?.name??e.exerciseId,dayId:s.dayId,sets:e.sets,credit:c.credit,direct:c.primary});
        }
    }
    return Object.fromEntries(Object.entries(muscles).map(([k,m])=>[k,{sets:r1(m.sets),direct:m.direct,days:m.days.size,
        directDays:m.directDays.size,lifts:m.lifts.sort((a,b)=>b.sets*b.credit-a.sets*a.credit)}]));
}

// The range a muscle's weekly sets should sit in this week.
export function muscleRange(prefs,phase,muscle){
    const band=AUDIT_BANDS[prefs.experience]??AUDIT_BANDS.intermediate;
    const p=PHASE_VOLUME[phase]??1,a=APPROACH[prefs.volumeApproach]??1;
    // Lats and upper back take back's priority unless set on their own.
    const pri=prefs.musclePriorities?.[muscle]??(['lats','upper_back'].includes(muscle)?prefs.musclePriorities?.back??'normal':MAJOR.includes(muscle)?'normal':null);
    if(!pri)return null;
    // Traps, forearms, adductors, abductors, neck and lower back at Maintain
    // are left as the engine leaves them: no weekly floor of their own (Dec 27
    // sweep: setting one to Maintain flagged every week as below minimum).
    if(pri==='maintenance'&&OPTIONAL_MUSCLES.includes(muscle))return null;
    // A Builder grip pause: no forearm floor in strength and peak blocks.
    if(muscle==='forearms'&&prefs.gripPause==='on'&&['strength_accumulation','intensification','peak'].includes(phase))return null;
    const m=PRIORITY[pri]??1;
    // Lats and upper back each carry part of back's range.
    // (a row also trains the lats, a pulldown the upper back: their parts
    // overlap, so each region's target and ceiling are more than a share).
    const region=['lats','upper_back'].includes(muscle),part=region?.4:1,partTarget=region?.55:1,partMax=region?.7:1;
    // Front delts, abs, traps, forearms and neck get much of their work from
    // the big lifts, so they take a smaller direct range (as the engine).
    const small=SMALL_RANGE[muscle]??1;
    // A peak's accessories serve the main lifts: the small muscles, already
    // trained by them, have no floor of their own there (Haiden's SekuFit plan).
    const min=phase==='peak'&&Object.hasOwn(SMALL_RANGE,muscle)?0:(pri==='maintenance'?band.min*.5:band.min)*small;
    // The upper end is a recovery ceiling, not a phase target: only peak and
    // recovery weeks lower it.
    const ceiling=['peak','recovery'].includes(phase)?Math.max(p,.6):1;
    return {min:r1(min*p*Math.min(a,1)*part),target:r1(band.target*p*a*m*partTarget*small),max:r1(band.max*ceiling*a*m*partMax)};
}

// With back as a focus, pushing may fall to 60% of pulling (Haiden, Dec 30:
// "60%", since pulling trains more muscles and a back focus adds pull work);
// otherwise two thirds.
export function backFocused(musclePriorities){
    return ['back','lats','upper_back'].some(m=>['high','primary','specialization'].includes(musclePriorities?.[m]));
}
export function pushPullViolation(chest,front,back,backFocus=false){
    const push=chest+front*.5;
    return back>0&&push>0&&(push/back<(backFocus?Math.min(.6,LIMITS.pushPull[0]):LIMITS.pushPull[0])||push/back>LIMITS.pushPull[1]);
}

// Every rule, every day and week, and every block and the cycle together.
// Returns the violations and the per-week summary the review screen shows.
// constrained: the engine's review of a plan built below the reference
// minimums because the days can't hold them (its coverage share), if any.
export function auditProgram(plan,catalog,{limits=null,constrained=null}={}){
    const prefs=plan?.preferences??{},weeks=plan?.weeks??[],violations=[];
    const v=(rule,detail)=>violations.push({rule,...detail});
    const byId=new Map(catalog.map(e=>[e.id,e]));
    const requested=Number.isSafeInteger(prefs.minutes)&&prefs.minutes>0?prefs.minutes*60:Infinity;
    let lastBuilding=null;
    // A pattern the plan's gym has no lift for (a vertical pull with only
    // dumbbells and a bench) is not a missing pattern (Dec 27 sweep).
    const gear=Array.isArray(prefs.equipment)?new Set(prefs.equipment):null,excluded=new Set(prefs.excludedExerciseIds??[]),inGym=new Map();
    const patternInGym=need=>{if(!gear)return true;if(!inGym.has(need))inGym.set(need,catalog.some(x=>PATTERN_TEST[need](x)&&
        catalogExerciseEligible(x,gear,prefs.allowBodyweight!==false,excluded)));return inGym.get(need);};
    const summary=weeks.map((w,wi)=>{
        const week=wi+1,dose=weekDose(w,catalog),days=[];
        // A later block can change the available time on the same day ID.
        const dayLimits=new Map();
        for(const {dayId} of w.sessions??[]){
            const caps=[requested];
            for(const source of [limits,w.constructionLimits?.days]){
                const cap=source?.find(d=>d.dayId===dayId)?.maximumSeconds;
                if(cap!==undefined)caps.push(cap);
            }
            const maximumSeconds=Math.min(...caps);
            if(Number.isSafeInteger(maximumSeconds)&&maximumSeconds>0)dayLimits.set(dayId,{maximumSeconds});
        }
        for(const s of w.sessions??[]){
            const lim=dayLimits.get(s.dayId),timing=w.audit?.days?.filter(d=>d.dayId===s.dayId);
            const seconds=timing?.length===1&&Number.isSafeInteger(timing[0].seconds)&&timing[0].seconds>0?timing[0].seconds:null;
            const sets=s.exercises.reduce((n,e)=>n+e.sets,0);
            days.push({dayId:s.dayId,intent:s.intent,sets,minutes:seconds==null?null:Math.ceil(seconds/60),
                lifts:s.exercises.map(e=>({exerciseId:e.exerciseId,name:displayName(byId.get(e.exerciseId))??e.exerciseId,sets:e.sets,
                    reps:e.prescription?.reps??null,rir:e.prescription?.rir??null,role:e.prescription?.role??null}))});
            // D1 time
            if(!lim||seconds===null)v('DAY_TIMING_UNVERIFIED',{week,dayId:s.dayId});
            else if(seconds>lim.maximumSeconds)v('DAY_OVER_TIME',{week,dayId:s.dayId,minutes:Math.ceil(seconds/60),cap:lim.maximumSeconds/60});
            // D2 one lift once, at most two of one movement pattern
            const ids=s.exercises.map(e=>e.exerciseId);
            for(const id of new Set(ids))if(ids.filter(x=>x===id).length>1)v('DAY_REPEATED_LIFT',{week,dayId:s.dayId,exerciseId:id});
            const fams={};for(const e of s.exercises){const f=byId.get(e.exerciseId)?.movementFamily;if(f)fams[f]=(fams[f]??0)+1;}
            for(const [f,n] of Object.entries(fams))if(n>LIMITS.sameFamilyPerDay)v('DAY_PATTERN_REPEATED',{week,dayId:s.dayId,pattern:f,lifts:n});
            // D6 the day's main patterns: a press on a push day, a row and a
            // pulldown or pull-up on a pull day, a squat and a hamstring hinge
            // or curl on a leg day (Nippard, Wolf and RP templates all build
            // days around these; isolations alone don't make the day).
            // Four or more full-body days: a lower lift and an upper one each day.
            const fullDays=(w.sessions??[]).filter(x=>x.intent==='full').length;
            const needs=requiredPatterns(s.intent,fullDays);
            if(BUILDING.has(w.phase))for(const need of needs){
                if(!s.exercises.some(e=>{const x=byId.get(e.exerciseId);return x&&PATTERN_TEST[need](x);})&&patternInGym(need))
                    v('DAY_MISSING_PATTERN',{week,dayId:s.dayId,intent:s.intent,pattern:need});
            }
            // D3 sets for one muscle in one session
            const perMuscle={};
            for(const e of s.exercises)for(const c of credits(byId.get(e.exerciseId)))if(c.muscle!=='back')perMuscle[c.muscle]=(perMuscle[c.muscle]??0)+e.sets*c.credit;
            // The muscles the builder caps per session; forearms, front delts, traps
            // and core take most of their sets indirectly from other lifts.
            for(const [m,n] of Object.entries(perMuscle))if(n>LIMITS.musclePerSession+.01&&SESSION_CAP_MUSCLES.includes(m))
                v('DAY_MUSCLE_OVERLOAD',{week,dayId:s.dayId,muscle:m,sets:r1(n),cap:LIMITS.musclePerSession});
            // D4 working sets per lift
            for(const e of s.exercises){
                const strength=['primary_strength','secondary_strength'].includes(e.prescription?.role);
                if(!(e.sets>=1)||e.sets>(strength?LIMITS.strengthSetsPerLift:LIMITS.setsPerLift))
                    v('DAY_LIFT_SETS',{week,dayId:s.dayId,exerciseId:e.exerciseId,sets:e.sets});
            }
        }
        const phase=w.phase,training=(w.sessions??[]).length;
        // W1 each muscle within its range. A week whose days are (nearly) full
        // can't always hold every minimum (two days of full body, say): there
        // each major muscle must get a fair share of what fits, so none is
        // left behind, and the week is marked limited for the review.
        const used=days.reduce((n,d)=>n+(d.minutes??0),0),caps=(w.sessions??[]).reduce((n,s)=>n+(dayLimits.get(s.dayId)?.maximumSeconds??0)/60,0);
        const ranged=AUDIT_MUSCLES.map(m=>[m,muscleRange(prefs,phase,m)]).filter(([,r])=>r);
        const need=ranged.filter(([m])=>MAJOR.includes(m)).reduce((n,[,r])=>n+r.min,0);
        const have=ranged.filter(([m])=>MAJOR.includes(m)).reduce((n,[m,r])=>n+Math.min(r.min,dose[m]?.sets??0),0);
        const engineShare=constrained?.coverageSharePermille;
        const limited=!!constrained;
        const share=!limited?1:Number.isFinite(engineShare)&&engineShare>0?engineShare/1000:have/need;
        // A peak's test week is the main lifts' primer and nothing else
        // (Haiden's SekuFit plan): no muscle minimum applies to it.
        const primer=phase==='peak'&&training>0&&(w.sessions??[]).every(s=>(s.exercises??[]).every(e=>e.prescription?.role==='primary_strength'));
        for(const [m,range] of ranged){
            const got=dose[m]?.sets??0,min=limited?r1(range.min*share*FAIR_SHARE_SLACK):range.min;
            if(!primer&&got<min-.01)v(limited?'WEEK_MUSCLE_UNFAIR_SHARE':'WEEK_MUSCLE_LOW',{week,phase,muscle:m,sets:got,min,...(limited?{share:r1(share)}:{})});
            // A taper (peak) cuts each muscle to at most three quarters of its
            // last building week (Bosquet et al. 2007: cut volume 40-60%,
            // keep intensity), or to the peak ceiling where that is higher.
            const taperMax=phase==='peak'&&lastBuilding?Math.max(range.max,r1((lastBuilding[m]?.sets??0)*TAPER_RATIO)):range.max;
            if(got>taperMax+.01)v('WEEK_MUSCLE_HIGH',{week,phase,muscle:m,sets:got,max:taperMax});
        }
        // W1b a focus muscle reaches the week's own target. A Builder plan aims
        // each focus (High, Specialization) at a preferred dose that climbs
        // through a building block; the week's total work for that muscle may
        // fall short of it by less than one set (Haiden, Dec 27: chest at
        // Priority gave lower chest volume than the plan's target).
        // A planned light week (lightWeek) is below the ramp on purpose.
        if(BUILDING.has(phase)&&!limited&&w.lightWeek!==true)for(const [m,range] of ranged){
            if(!FOCUS.has(prefs.musclePriorities?.[m]))continue;
            const t=(w.audit?.ledgers??[]).find(x=>x.id==='fractional.'+m);
            const got=dose[m]?.sets??0,want=Number.isFinite(t?.preferred)?r1(t.preferred/1000):null;
            // A miss counts where a day that trains the muscle still had five
            // minutes left: a week whose days are full keeps every muscle's
            // minimum first (W1), and the review marks it limited.
            const room=new Set((dose[m]?.lifts??[]).filter(l=>l.direct).map(l=>l.dayId)),
                spare=(w.audit?.days??[]).some(d=>room.has(d.dayId)&&dayLimits.get(d.dayId)&&dayLimits.get(d.dayId).maximumSeconds-d.seconds>=300);
            // Only dedicated sets can satisfy the flexible PPL preference.
            if(m==='biceps'&&dose[m]?.direct>=flexibleCurlGoal(plan,w))continue;
            if(want!==null&&spare&&got<want-1+.01)v('WEEK_FOCUS_BELOW_TARGET',{week,phase,muscle:m,sets:got,target:want});
        }
        // W2 small muscles get their own sets
        if(phase!=='peak'&&phase!=='recovery')for(const m of DIRECT_REQUIRED)if(muscleRange(prefs,phase,m)&&!(dose[m]?.direct>0))
            v('WEEK_NO_DIRECT_WORK',{week,phase,muscle:m});
        // W3 frequency: twice a week for majors (arms by their own sets), or
        // as often as the split has days for that muscle when that is less.
        if(training>=2&&phase!=='peak'&&phase!=='recovery')for(const m of MAJOR){
            if(!muscleRange(prefs,phase,m))continue;
            const planned=(w.sessions??[]).filter(s=>(DAY_INTENT_MUSCLES[s.intent]??[]).includes(m)).length;
            const want=Math.min(2,planned);
            const n=['biceps','triceps'].includes(m)?dose[m]?.directDays??0:dose[m]?.days??0;
            if(n<want)v('WEEK_ONCE_A_WEEK',{week,phase,muscle:m,days:n,splitDays:planned});
        }
        // W4 balance
        const pushes=(dose.chest?.sets??0)+(dose.front_delts?.sets??0)*.5,pulls=(dose.back?.sets??0);
        // A peak follows its main lifts (a bench peak presses more than it
        // pulls), so the balance check is for building and lighter weeks.
        if(phase!=='peak'&&pushPullViolation(dose.chest?.sets??0,dose.front_delts?.sets??0,pulls,backFocused(prefs?.musclePriorities)))
            v('WEEK_PUSH_PULL_BALANCE',{week,push:r1(pushes),pull:r1(pulls)});
        const q=dose.quads?.sets??0,h=dose.hamstrings?.sets??0;
        if(q>0&&h>0&&(q/h<LIMITS.quadHam[0]||q/h>LIMITS.quadHam[1]))v('WEEK_QUAD_HAM_BALANCE',{week,quads:q,hamstrings:h});
        const daySets=days.map(d=>d.sets);
        if(daySets.length>1&&Math.max(...daySets)>LIMITS.dayRatio*Math.min(...daySets))
            v('WEEK_DAY_BALANCE',{week,most:Math.max(...daySets),fewest:Math.min(...daySets)});
        if(BUILDING.has(phase))lastBuilding=dose;
        return {week,phase,blockId:w.blockId,weekInBlock:w.weekInBlock,total:daySets.reduce((a,b)=>a+b,0),
            ...(limited?{limited:{share:r1(share),minutes:used,cap:caps,engineShare:engineShare??null}}:{}),
            // A range's target is the week's own target where the engine set one
            // (its preferred dose this week), so the review shows what the week
            // aims at; otherwise the reference target for the level.
            muscles:Object.fromEntries(AUDIT_MUSCLES.filter(m=>dose[m]||muscleRange(prefs,phase,m)).map(m=>{const range=muscleRange(prefs,phase,m),
                t=(w.audit?.ledgers??[]).find(x=>x.id==='fractional.'+m);
                return [m,{...(dose[m]??{sets:0,direct:0,days:0,directDays:0,lifts:[]}),
                    range:range&&Number.isFinite(t?.preferred)&&t.preferred>0?{...range,target:r1(t.preferred/1000)}:range}];})),days,
            // The engine's own dose targets for the week, in sets, beside the
            // audit's independent count (min, preferred, max, reached).
            targets:Object.fromEntries((w.audit?.ledgers??[]).filter(t=>/^(direct|fractional)\./.test(t.id))
                .map(t=>[t.id,[t.min,t.preferred,t.max,t.actual].map(n=>Number.isFinite(n)?r1(n/1000):null)]))};
    });
    // Blocks: the same lifts each week; sets only climb or hold while building.
    // A planned light week (plan.weeks[i].lightWeek) may drop sets; the week
    // after it is held to the week before it.
    const light=new Set((plan.weeks??[]).flatMap((w,i)=>w.lightWeek===true?[i]:[]));
    for(let i=1;i<summary.length;i++){
        if(light.has(i))continue;
        const j=light.has(i-1)&&i>=2&&summary[i-2].blockId===summary[i].blockId?i-2:i-1;
        const a=summary[j],b=summary[i];if(a.blockId!==b.blockId)continue;
        const roster=d=>d.lifts.map(l=>l.exerciseId).sort().join(',');
        // A taper (peak) or recovery week may drop lifts; a building block keeps them.
        if(!BUILDING.has(b.phase))continue;
        for(const d of b.days){const p=a.days.find(x=>x.dayId===d.dayId);if(p&&roster(p)!==roster(d))v('BLOCK_ROSTER_CHANGED',{week:b.week,dayId:d.dayId});}
        for(const m of Object.keys(b.muscles)){
            const before=a.muscles[m]?.sets??0,now=b.muscles[m]?.sets??0;
            if(now<before-.01&&(muscleRange(prefs,b.phase,m)||before>0))v('BLOCK_VOLUME_DROPS',{week:b.week,muscle:m,from:before,to:now});
        }
        if(b.total<a.total)v('BLOCK_TOTAL_DROPS',{week:b.week,from:a.total,to:b.total});
    }
    // Cycle: strength below hypertrophy, peak and recovery lowest.
    const blocks=[];for(const s of summary){const last=blocks.at(-1);if(last&&last.blockId===s.blockId&&last.phase===s.phase)last.weeks.push(s);else blocks.push({blockId:s.blockId,phase:s.phase,weeks:[s]});}
    const mean=b=>b.weeks.reduce((n,w)=>n+w.total,0)/b.weeks.length;
    for(let i=1;i<blocks.length;i++){
        const a=blocks[i-1],b=blocks[i];
        if((PHASE_VOLUME[b.phase]??1)<(PHASE_VOLUME[a.phase]??1)&&mean(b)>mean(a)+.5)
            v('CYCLE_PHASE_VOLUME_ORDER',{blockId:b.blockId,phase:b.phase,mean:r1(mean(b)),previous:r1(mean(a)),previousPhase:a.phase});
    }
    return {status:violations.length?'program_audit_failed':'program_audit_passed',violations,weeks:summary};
}
// The rules every Builder plan must pass whatever its split and time: each
// day valid (time, lifts, patterns, per-session dose), each week at its
// minimums with direct arm and delt work, each block steady. Tests check
// these in place of pinned set counts.
export const CORE_RULES=Object.freeze(['DAY_TIMING_UNVERIFIED','DAY_OVER_TIME','DAY_REPEATED_LIFT','DAY_PATTERN_REPEATED','DAY_MUSCLE_OVERLOAD','DAY_LIFT_SETS',
    'DAY_MISSING_PATTERN','WEEK_MUSCLE_LOW','WEEK_FOCUS_BELOW_TARGET','WEEK_MUSCLE_UNFAIR_SHARE','WEEK_NO_DIRECT_WORK','BLOCK_ROSTER_CHANGED','BLOCK_VOLUME_DROPS','BLOCK_TOTAL_DROPS']);
export function coreViolations(plan,catalog,options){
    return auditProgram(plan,catalog,options).violations.filter(v=>CORE_RULES.includes(v.rule));
}
