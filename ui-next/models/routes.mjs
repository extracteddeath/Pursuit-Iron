// Where a link goes. Boards come from the design handoff and link by the
// board's own name; some of those boards were ported under another name, and
// some describe features only the phone app has. Every such name is resolved
// here, so no link can land on a screen ui-next doesn't own.
// models/route-ownership.test.mjs checks every link the app can render.
const ALIAS={BuilderPath:'BuilderEquipment',Program:'ProgramEditor',DayEditor:'ProgramEditor',
    // Tab names as the boards and older links spell them.
    Today:'Main',today:'Main',plan:'Plan',progress:'Progress',library:'Exercises',you:'You',prep:'WorkoutPrep',
    // Auto Coach's permissions and its "small changes without asking" consent.
    CoachPermissions:'CoachManage',
    // The Training maxes board's back arrow names the screen it was drawn under.
    BuilderPolicies:'back'};
// The board Review is the review of an Optimize: open it straight on that review.
const WITH_PARAMS={LibraryManage:['Plan',{programs:'1'}],Review:['OptimizeRefresh',{optimize:'1'}]};
export const PHONE_ONLY={Reminders:'Reminders are set in the Pursuit Iron phone app.',HealthData:'Health data is set in the Pursuit Iron phone app.'};

export function resolveRoute(name,params={}){
    // Tablet boards link to "<Name>Tablet"; routes are phone names.
    const n=String(name).replace(/Tablet$/,'');
    if(PHONE_ONLY[n])return {name:null,params,notice:PHONE_ONLY[n]};
    if(WITH_PARAMS[n])return {name:WITH_PARAMS[n][0],params:{...WITH_PARAMS[n][1],...params}};
    return {name:ALIAS[n]??n,params};
}
