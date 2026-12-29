// Automatic backups (Haiden, Dec 29: brought over from the AI Studio app, with
// "a few dated copies" instead of one that is written over). Both apps save
// one copy a day of everything the lifter has, on the device; this decides
// which copies stay and how the list reads. No storage here: the web keeps
// copies in its own database (ui-next/models/auto-backups.mjs), Android in its
// files (data/AutoBackups.kt).
//
// A copy: {id, kind, day, at, workouts, programs}
//   kind  'day': the last state of that day; written again as the day goes on.
//         'restore': what was on the device just before a copy was restored.
//   day   the lifter's own date, YYYY-MM-DD; at: when it was made, in ms.
export const KEEP_DAYS=5,KEEP_WEEKS=3,KEEP_RESTORES=2;
// Today's copy is written again after a finished workout, or this long after the last one.
export const RECOPY_MS=10*60*1000;
const DAY=86400000,MONTH=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const n=day=>Math.round(Date.parse(day+'T00:00:00Z')/DAY);
// Weeks run Monday to Sunday (1970-01-01 was a Thursday).
const week=day=>Math.floor((n(day)+3)/7);
const newest=(a,b)=>b.at-a.at;

// The copies that stay: the latest days, then the last copy of each of a few
// weeks before them, and what was here before the latest restores.
export function copiesToKeep(copies){
    const days=copies.filter(c=>c.kind==='day').sort((a,b)=>n(b.day)-n(a.day)||newest(a,b)),keep=days.slice(0,KEEP_DAYS),weeks=new Set(keep.map(c=>week(c.day)));
    let older=0;
    for(const c of days.slice(KEEP_DAYS)){
        if(older>=KEEP_WEEKS)break;
        if(weeks.has(week(c.day)))continue;
        weeks.add(week(c.day));keep.push(c);older++;
    }
    return [...keep,...copies.filter(c=>c.kind==='restore').sort(newest).slice(0,KEEP_RESTORES)].map(c=>c.id);
}
// Whether to write today's copy now: nothing to keep on a new device, and not
// for every small change. last: the newest day copy.
export function copyDue({last=null,today,at,workouts=0,programs=0,changed=true}={}){
    if(!changed||!(workouts>0||programs>0))return false;
    return !last||last.day!==today||last.workouts!==workouts||at-last.at>=RECOPY_MS||at<last.at;
}
export function dayText(day,today){
    const d=n(today)-n(day),[y,m,x]=day.split('-').map(Number);
    return d===0?'Today':d===1?'Yesterday':MONTH[m-1]+' '+x+(y===Number(today.slice(0,4))?'':', '+y);
}
const some=(k,one)=>k+' '+one+(k===1?'':'s');
// The list both apps show, newest first. clock(at): the time of day as the
// device writes it. lastFile: the day a backup file was last saved, or null.
export function backupList({copies=[],today,lastFile=null,times={}}={}){
    const rows=[...copies].sort(newest).map(c=>({id:c.id,kind:c.kind,title:(c.kind==='restore'?'Before a restore · ':'')+dayText(c.day,today)+(times[c.id]?', '+times[c.id]:''),
        detail:some(c.workouts??0,'workout')+' · '+some(c.programs??0,'program')}));
    const last=[...copies].filter(c=>c.kind==='day').sort(newest)[0];
    return {status:'backup_list_ready',rows,keep:copiesToKeep(copies),
        latest:last?'Last copy: '+dayText(last.day,today).replace(/^[TY]/,x=>x.toLowerCase())+(times[last.id]?', '+times[last.id]:''):'The first copy is made after you build a program.',
        file:lastFile?'Last file saved '+dayText(lastFile,today).replace(/^[TY]/,x=>x.toLowerCase())+'.':'No backup file saved yet.',
        note:'A copy of your programs, workouts and settings is saved on this device each day you use the app. The last '+KEEP_DAYS+' days stay, then one a week for '+KEEP_WEEKS+' weeks. They go if the app or its data is removed, so save a file now and then too.'};
}
