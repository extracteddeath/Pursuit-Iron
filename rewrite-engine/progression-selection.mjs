// Pure method selection. Explicit athlete choices are never overwritten.
// Advanced wave/e1RM methods remain explicit unsupported boundaries until
// the independent evaluator implements and verifies them.
const supported=new Set(['double','dynamic','linear','ladder']);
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
    const requested=input.manualMethod??input.requestedMethod??'auto';
    if(requested!=='auto'){
        if(!known.has(requested))return fail('UNKNOWN_METHOD',requested);
        if(!supported.has(requested))return fail('METHOD_NOT_IMPLEMENTED',requested);
        if(input.loadingMode==='bodyweight'&&requested!=='ladder')
            return fail('BODYWEIGHT_METHOD_UNSUPPORTED',requested);
        return choose(requested,'manual','EXPLICIT_METHOD_RETAINED');
    }
    if(input.loadingMode==='bodyweight')
        return choose('ladder','auto','BODYWEIGHT_REP_PROGRESSION');
    // Recovery and peak phases avoid promising rapid linear increases.
    // This is deliberately provisional pending the wave/e1RM implementation.
    if(input.phase==='peak'||input.phase==='recovery'||input.phase==='maintenance')
        return choose('double','auto','CONSERVATIVE_PHASE_DEFAULT');
    const strength=input.role==='primary_strength'||input.role==='secondary_strength';
    if(input.experience==='novice'&&strength&&ex.flags.compound&&
        (ex.flags.barbell||Number(ex.stability)>=6)&&Number(ex.loadability)>=5)
        return choose('linear','auto','NOVICE_LOADABLE_STRENGTH');
    if(ex.flags.compound&&!ex.flags.barbell&&input.quickLoadChanges===true)
        return choose('dynamic','auto','PRACTICAL_POSITIONAL_LOADING');
    return choose('double','auto','ROBUST_REP_FIRST_DEFAULT');
}
