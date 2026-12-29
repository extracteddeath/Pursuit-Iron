// The logger's one-line tip for a lift, from its method and today's target. Both
// apps show this text; neither suggests a load the engine didn't set.
const HEAD={double:'Chase reps.',dynamic:'Set by set.',linear:'Linear.',ladder:'Rep ladder.',wave:'Wave.',percentage:'Percentage.',
    top_set:'Top set.',straight_curve:'Strength curve.',e1rm:'Estimated max.'};
const num=x=>String(Math.round(x*100)/100);
// range is the planned rep range, or null for exact reps. target is {load, reps, rir}.
// held is the planned extension type skipped today for an injury (injuryAmplifierHold).
const HELD={drop_set:'drop set',myo_reps:'myo-reps',rest_pause:'rest-pause',lengthened_partials:'lengthened partials'};
export function methodTip({method,range=null,target,held=null}){
    if(!target)return null;
    const tip=baseTip({method,range,target});
    return held&&HELD[held]?{...tip,d:tip.d+' No '+HELD[held]+' today: your injury journal lists this area. You can still add one.'}:tip;
}
function baseTip({method,range,target}){
    const reps=range&&['double','dynamic','ladder'].includes(method)?range[0]+'–'+range[1]:String(target.reps);
    return {t:HEAD[method]??'Today.',d:{double:'Hit the top of '+reps+' on every set and the load goes up next time.',
        dynamic:'Each set’s result sets the next. Aim '+reps+' at RIR '+target.rir+'.',
        linear:'Same load across sets; success adds load next time.'}[method]??
        ('Aim '+reps+(Number.isFinite(target.load)?' @ '+num(target.load):'')+' at RIR '+target.rir+'.')};
}
