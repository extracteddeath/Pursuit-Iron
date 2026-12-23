// The logger's one-line tip for a lift, from its method and today's target. Both
// apps show this text; neither suggests a load the engine didn't set.
const HEAD={double:'Chase reps.',dynamic:'Set by set.',linear:'Linear.',ladder:'Rep ladder.',wave:'Wave.',percentage:'Percentage.',
    top_set:'Top set.',straight_curve:'Strength curve.',e1rm:'Estimated max.'};
const num=x=>String(Math.round(x*100)/100);
// range is the planned rep range, or null for exact reps. target is {load, reps, rir}.
export function methodTip({method,range=null,target}){
    if(!target)return null;
    const reps=range&&['double','dynamic','ladder'].includes(method)?range[0]+'–'+range[1]:String(target.reps);
    return {t:HEAD[method]??'Today.',d:{double:'Hit the top of '+reps+' on every set and the load goes up next time.',
        dynamic:'Each set’s result sets the next. Aim '+reps+' at RIR '+target.rir+'.',
        linear:'Same load across sets; success adds load next time.'}[method]??
        ('Aim '+reps+(Number.isFinite(target.load)?' @ '+num(target.load):'')+' at RIR '+target.rir+'.')};
}
