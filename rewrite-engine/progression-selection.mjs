// Pure method selection. Explicit athlete choices are never overwritten.
// Advanced methods require explicit suitability and evidence/definition context.
// Choosing a method is not authorizing a load or approving a wave.
const supported=new Set(['double','dynamic','linear','ladder','e1rm','wave']);
const known=new Set([...supported,'wave','e1rm']);
const roles=new Set(['primary_strength','secondary_strength','hypertrophy_compound','hypertrophy_isolation']);
const phases=new Set(['foundation','hypertrophy_accumulation','mixed_accumulation',
    'strength_accumulation','intensification','peak','maintenance','recovery']);
const fail=(reason,detail=null)=>({status:'selection_unresolved',reason,detail});
const choose=(method,source,reason)=>({status:'method_selected',method,source,reason});
export function selectProgressionMethod(input){
    const ex=input?.exercise;
    if(!ex||!ex.flags||typeof ex.flags.bodyweight!=='boolean'||typeof ex.flags.barbell!=='boolean'||
        typeof ex.flags.compound!=='boolean'||!roles.has(input.role)||!phases.has(input.phase)||
        !['novice','intermediate','advanced'].includes(input.experience)||
        !['external_load','bodyweight'].includes(input.loadingMode))
        return fail('INVALID_SELECTION_CONTEXT');
    const strength=input.role==='primary_strength'||input.role==='secondary_strength';
    const reliable=ex.flags.compound&&(ex.flags.barbell||
        (Number(ex.stability)>=6&&Number(ex.loadability)>=7));
    const lowRep=Array.isArray(input.reps)&&input.reps.length===2&&
        input.reps.every(Number.isSafeInteger)&&input.reps[0]>=1&&input.reps[0]<=input.reps[1]&&input.reps[1]<=8;
    const e1rmReady=strength&&reliable&&lowRep&&input.effortEvidenceReady===true;
    const waveReady=strength&&reliable&&lowRep&&input.approvedWaveReady===true;
    const requested=input.manualMethod??input.requestedMethod??'auto';
    if(requested!=='auto'){
        if(!known.has(requested))return fail('UNKNOWN_METHOD',requested);
        if(!supported.has(requested))return fail('METHOD_NOT_IMPLEMENTED',requested);
        if(input.loadingMode==='bodyweight'&&requested!=='ladder')
            return fail('BODYWEIGHT_METHOD_UNSUPPORTED',requested);
        if(requested==='wave'&&!waveReady)return fail('WAVE_CONTEXT_REQUIRED',requested);
        if(requested==='e1rm'&&!e1rmReady)return fail('E1RM_CONTEXT_REQUIRED',requested);
        return choose(requested,'manual','EXPLICIT_METHOD_RETAINED');
    }
    if(input.loadingMode==='bodyweight')
        return choose('ladder','auto','BODYWEIGHT_REP_PROGRESSION');
    if(input.experience!=='novice'&&input.phase==='peak'&&e1rmReady)
        return choose('e1rm','auto','LOW_REP_VERIFIED_STRENGTH');
    if(input.experience!=='novice'&&input.phase==='intensification'&&waveReady&&input.blockWeeks>=5)
        return choose('wave','auto','APPROVED_STRENGTH_WAVE');
    // No invented evidence or wave to support an advanced method. Peak,
    // maintenance and recovery keep the simple rep/load method that fits
    // the exercise, as the original engine did: per-set (dynamic) loading
    // where load changes are quick, one shared load otherwise.
    const positional=ex.flags.compound&&!ex.flags.barbell&&input.quickLoadChanges===true;
    if(input.phase==='peak'||input.phase==='recovery'||input.phase==='maintenance')
        return positional?choose('dynamic','auto','CONSERVATIVE_PHASE_POSITIONAL'):choose('double','auto','CONSERVATIVE_PHASE_DEFAULT');
    // A novice on any loadable, stable compound (not only a main lift) can
    // take simple load steps while adaptation is rapid, as the original
    // engine chose; isolation work stays rep-first.
    if(input.experience==='novice'&&ex.flags.compound&&
        (ex.flags.barbell||Number(ex.stability)>=6)&&Number(ex.loadability)>=5)
        return choose('linear','auto',strength?'NOVICE_LOADABLE_STRENGTH':'NOVICE_LOADABLE_COMPOUND');
    if(positional)
        return choose('dynamic','auto','PRACTICAL_POSITIONAL_LOADING');
    return choose('double','auto','ROBUST_REP_FIRST_DEFAULT');
}
