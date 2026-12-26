// A lift's own notes, as both loggers list and edit them: which show now, how
// long each one does in plain words, and the choices for a new one. One view
// model from the notes and the injury journal; web and Android render it as is.
import {readTrainingNotes,trainingNoteShows} from './training-notes.mjs';
import {readInjuryJournal} from './injury-journal.mjs';

const REGION=Object.freeze({shoulder:'shoulder',elbow:'elbow',wrist:'wrist',hip:'hip',knee:'knee',ankle:'ankle',neck:'neck',
    upper_back:'upper back',lower_back:'low back',chest:'chest',core:'core'});
// A choice's id is what saveLiftNote takes back as lasts.
export const noteLastsId=l=>!l?'always':l.kind==='injury'?'injury:'+(l.region??'any'):'next_session';
export function noteLastsOf(id){
    if(id==='always')return null;
    if(id==='next_session')return {kind:'next_session'};
    const region=typeof id==='string'&&id.startsWith('injury:')?id.slice(7):null;
    return region==='any'?{kind:'injury',region:null}:region&&Object.hasOwn(REGION,region)?{kind:'injury',region}:undefined;
}
const injuryChoice=region=>region?{id:'injury:'+region,label:`While your ${REGION[region]} is hurt`,hint:`Shows only while a ${REGION[region]} injury is open`}:
    {id:'injury:any',label:'While you have an injury',hint:'Shows only while an injury is open'};

export function liftNotesView(w,exerciseId){
    const read=readTrainingNotes(w,{kind:'exercise',exerciseId});
    if(read.status!=='training_notes_ready')return {status:'lift_notes_unavailable',reason:read.reason};
    const open=[...new Set((readInjuryJournal(w).active??[]).map(e=>e.report?.region).filter(r=>Object.hasOwn(REGION,r)))];
    const label=(n,shows)=>{
        const l=n.lasts;
        if(!l)return 'Always';
        if(l.kind==='next_session')return shows?'Until your next session is done':'Done: your next session has passed';
        const where=l.region?`your ${REGION[l.region]} is hurt`:'you have an injury';
        return shows?'While '+where:`Hidden until ${where}`;
    };
    const notes=read.notes.map(n=>{const showing=trainingNoteShows(w,n);
        return {id:n.id,revision:n.revision,text:n.text,pinned:n.pinned,lasts:noteLastsId(n.lasts),showing:n.pinned&&showing,label:label(n,showing)};});
    // What shows in the logger comes first.
    notes.sort((a,b)=>Number(b.showing)-Number(a.showing));
    const choices=[{id:'always',label:'Always',hint:'Shows every time this lift comes up'},
        {id:'next_session',label:'Until next session',hint:'Shows through your next workout with this lift, then goes away'},
        ...(open.length?open:[null]).map(injuryChoice)];
    // A saved note keeps its own choice, open injury or not.
    for(const n of notes)if(!choices.some(c=>c.id===n.lasts))choices.push(injuryChoice(n.lasts==='injury:any'?null:n.lasts.slice(7)));
    return {status:'lift_notes_ready',exerciseId,notes,choices,
        injuryNote:open.length?null:'No injury is open right now, so a note like that stays hidden until you report one.'};
}
