// A lift's own notes in the workout logger: what each says and how long it
// shows (always, until the next session, or while an injury is open). The list,
// the choices and their words come from rewrite-engine/lift-notes-view.mjs, as
// on Android; adapters/Workout.js (notesProps) saves them.
import {createElement as h,Fragment} from 'react';
import {Sheet} from '../kit.js';

export function LiftNotes({name,notes,choices,injuryNote,edit,busy,onOpen,onNew,onText,onLasts,onSave,onDelete,onBack,onClose}){
    if(!edit)return h(Sheet,{title:'Notes for '+name,onClose},
        h('div',{className:'nx-gr',role:'list','aria-label':'Notes'},notes.map(n=>h('button',{key:n.id,type:'button',role:'listitem',className:'nx-note','data-showing':n.showing?'true':'false',onClick:()=>onOpen(n)},
            h('span',{className:'t'},n.text),h('span',{className:'s'},n.label)))),
        h('button',{type:'button',className:'nx-btn','data-kind':'tonal',onClick:onNew},'Add a note'));
    const injury=edit.lasts.startsWith('injury:');
    return h(Sheet,{title:edit.id?'Edit note':'New note',label:'Note for '+name,onClose},
        h('textarea',{className:'nx-note-text',rows:3,maxLength:4000,value:edit.text,onChange:e=>onText(e.target.value),placeholder:'Seat height, grip, a cue to remember','aria-label':'Note for '+name}),
        h('div',{className:'nx-gr',role:'radiogroup','aria-label':'How long this note shows'},choices.map(c=>h('button',{key:c.id,type:'button',className:'nx-note',role:'radio',
            'aria-checked':c.id===edit.lasts?'true':'false',onClick:()=>onLasts(c.id)},h('span',{className:'t'},c.label),h('span',{className:'s'},c.hint)))),
        injury&&injuryNote&&h('div',{className:'hint'},injuryNote),
        h('div',{className:'nx-note-acts'},
            edit.id?h('button',{type:'button',className:'nx-btn','data-kind':'out',disabled:busy,onClick:onDelete},'Delete'):notes.length>0&&h('button',{type:'button',className:'nx-btn','data-kind':'out',onClick:onBack},'Back'),
            h('button',{type:'button',className:'nx-btn','data-full':'',disabled:busy||!edit.text.trim(),onClick:onSave},edit.id?'Update note':'Save note')));
}
