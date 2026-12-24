// "How do you feel?" on Today, as plain values both apps draw. Three answers
// stand for the engine's daily check-in (energy, sleep and soreness, 1 to 5,
// 1 the worst). Beat up is low enough to turn on readiness advice for the day;
// nothing changes in the plan unless the lifter picks an option.
export const FEEL=[
    {id:'fresh',label:'Fresh',sub:'slept well',scores:{energy:4,sleep:4,soreness:4}},
    {id:'normal',label:'Normal',sub:'as usual',scores:{energy:3,sleep:3,soreness:3}},
    {id:'beat_up',label:'Beat up',sub:'sore or tired',scores:{energy:2,sleep:3,soreness:2}}
];
// The answer a saved check-in reads as: any 1 or 2 is beat up, all 4 or more fresh.
export function feelOf(checkIn){
    if(!checkIn)return null;
    const s=[checkIn.energy,checkIn.sleep,checkIn.soreness];
    if(s.some(n=>!Number.isInteger(n)))return null;
    return s.some(n=>n<=2)?'beat_up':s.every(n=>n>=4)?'fresh':'normal';
}
const NOTE={fresh:'Train as planned. When sets feel easy, the weight goes up next time.',
    normal:'Train as planned.',
    beat_up:'Today shows options to go shorter or lighter. Nothing changes unless you pick one.'};
export function feelCard(checkIn){
    const on=feelOf(checkIn);
    return {title:'How do you feel?',chosen:on,
        options:FEEL.map(f=>({id:f.id,label:f.label,sub:f.sub,on:f.id===on})),
        note:on?NOTE[on]:'Tell me before you start. A hard day shows lighter options.'};
}
// The check-in value to save for an answer on a date.
export function feelCheckIn(id,date,note=''){
    const f=FEEL.find(x=>x.id===id);
    return f?{date,...f.scores,note}:null;
}
