// Consistency on Progress › History, as plain values both apps draw: the last
// ten weeks, Monday to Sunday, one square a day, shaded by workouts finished.
// Dates are the device's local days; days after today are left blank.
const DAY=86400000;
const key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
export function consistencyModel(finishedAts,nowMs,weeks=10){
    const counts=new Map();
    for(const t of finishedAts??[])if(Number.isFinite(t)){const k=key(new Date(t));counts.set(k,(counts.get(k)??0)+1);}
    const now=new Date(nowMs),today=key(now);
    const start=new Date(now.getFullYear(),now.getMonth(),now.getDate()-((now.getDay()+6)%7)-(weeks-1)*7);
    const cols=[];let active=0;
    for(let w=0;w<weeks;w++){
        const col=[];
        for(let d=0;d<7;d++){
            const day=new Date(start.getFullYear(),start.getMonth(),start.getDate()+w*7+d),k=key(day);
            const future=k>today,count=future?0:counts.get(k)??0;
            if(count)active++;
            col.push({date:k,count,future,level:future?'future':count>=2?'two':count===1?'one':'none'});
        }
        cols.push(col);
    }
    return {weeks:cols,activeDays:active,sub:'Last '+weeks+' weeks · '+active+' active day'+(active===1?'':'s'),
        badge:active?active+'d logged':'Start today',note:'Each square is one day, Monday to Sunday. The stronger the color, the more workouts that day.'};
}
