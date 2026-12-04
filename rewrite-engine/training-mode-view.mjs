import {validContinuous,COACH_PERMISSIONS,continuousPreset} from './continuous-policy.mjs';

// Presentation contract: one training-mode picker and shared configuration
// across onboarding, creation, settings and existing plans. UI never
// implements a second coaching rule or equates progression with coaching.
const permissionLabels={volume:'Adjust training volume',deload:'Schedule recovery weeks',
    exercises:'Change exercises',split:'Change training split',phase:'Choose future phases',
    frequency:'Change training frequency'};
export const TRAINING_MODE_OPTIONS=Object.freeze([
    Object.freeze({id:'fixed_program',title:'Program',description:'Follow a defined training block.'}),
    Object.freeze({id:'fixed_cycle',title:'Training cycle',description:'Follow a planned sequence of training phases.'}),
    Object.freeze({id:'continuous',title:'Continuous Training',description:'Keep training beyond each completed block.'})
]);
export function trainingModeView(plan,assessment){
    if(!plan)return {status:'mode_unresolved',reason:'PLAN_REQUIRED'};
    if(plan.continuous===undefined){
        if(plan.legacyContinuousMode)return {status:'mode_unresolved',reason:'CONTINUOUS_MIGRATION_REQUIRED'};
        return {status:'mode_ready',mode:plan.kind==='cycle'?'fixed_cycle':'fixed_program',
            progressionIncluded:true,coaching:null};
    }
    if(!validContinuous(plan.continuous))return {status:'mode_unresolved',reason:'INVALID_CONTINUOUS_CONFIGURATION'};
    const c=plan.continuous,defaults=continuousPreset(c.preset).configuration.permissions;
    const customized=COACH_PERMISSIONS.some(k=>defaults[k]!==c.permissions[k]);
    const coaching=assessment?.status==='coach_assessment_ready'&&assessment.planId===plan.id&&
        assessment.planRevision===plan.revision&&validContinuous(assessment.configuration)&&
        assessment.configuration.preset===c.preset&&COACH_PERMISSIONS.every(k=>assessment.configuration.permissions[k]===c.permissions[k])?{
        state:assessment.state,reason:assessment.reason,
        recommendations:structuredClone(assessment.recommendations),
        mayAutoApply:false
    }:{state:'collecting_evidence',reason:'NO_REVIEWED_ASSESSMENT',recommendations:[],mayAutoApply:false};
    return {status:'mode_ready',mode:'continuous',preset:c.preset,customized,
        title:'Continuous Training',presetTitle:c.preset==='guided'?'Guided':'Auto Coach',
        progressionIncluded:true,permissions:COACH_PERMISSIONS.map(id=>({
            id,label:permissionLabels[id],enabled:c.permissions[id]})),
        coaching,canConfigure:true,configurationChangesRegenerateExistingWeeks:false};
}
