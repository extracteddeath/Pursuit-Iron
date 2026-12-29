// The strength standards card on Progress, from the shared strength view.
const num=n=>Number.isInteger(n)?n.toLocaleString('en-US'):Number(n.toFixed(1)).toLocaleString('en-US');
// Strength standards as the old Progress card showed them (Haiden, Dec 29): each lift's
// level on a six-step ladder, times bodyweight and what it takes to reach the next level,
// then the score over time over the level bands. Same values as Android (strength-view.mjs).
export function standardsCard(sv,editDetails,all,share){
    if(!sv)return null;
    const who=sv.reference&&sv.bodyWeight?'Compared with '+(sv.reference==='female'?'women':'men')+(sv.age?', age '+sv.age:'')+', '+num(sv.bodyWeight)+' '+sv.unit:null;
    const lifts=sv.levels.map(x=>({id:x.exerciseId,n:x.name,level:x.level,step:x.levelIndex,ratio:x.ratio!=null?x.ratio.toFixed(2)+'×BW':'',
        next:x.next?'+'+num(x.next.toGo)+' '+sv.unit+' e1RM → '+x.next.level:x.levelIndex===5?'Top level':'',related:x.related}));
    const pts=sv.trend?.points??[];
    return {who,missing:sv.missing,lifts,editDetails,all,share,
        // Empty: what to log to fill it.
        empty:!sv.missing.length&&!lifts.length?'Log a barbell squat, bench press, deadlift, overhead press or row, or a dumbbell press or row, to see your levels here.':
            sv.missing.length?'Add your '+[sv.missing.includes('body_weight')&&'bodyweight',sv.missing.includes('reference')&&'standards choice (men or women)'].filter(Boolean).join(' and ')+
                ' to compare your lifts with strength standards.':null,
        score:sv.score!=null?Math.round(sv.score):null,level:sv.level,change:sv.trend?.change,points:pts,bands:sv.trend?.bands??[]};
}