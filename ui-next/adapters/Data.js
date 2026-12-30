// Data and backup — board Data.
// Backup / restore open the BackupRestore board (engine restore replaces the
// workspace after a saved safety copy; there is no in-place merge or undo).
// CSV export uses the engine's complete revision-bound, formula-safe packet.
// "Check my programs" runs readProgramIntegrity (read-only; never repairs).
// CSV import adds workouts from this app's export or another app's as
// reference-only history after a preview (never coaching receipts). Engine channels have no API yet.
import {createElement as h} from 'react';
import {Adapter} from '../board.js';
import {Sheet} from '../kit.js';
import {autoBackups} from '../models/auto-backups.mjs';
import {readHistoryFile,importHistoryFile} from '../../rewrite-engine/history-file.mjs';

const plural=(n,what)=>n.toLocaleString('en-US')+' '+what+(n===1?'':'s');

const CHECK={workspace:'Your saved data',plan_structure:'Program structure',construction_recipe:'How the program was built',finished_workouts:'Logged workouts',
    active_workout:'Workout in progress',calendar:'Calendar links',unlinked_history:'Older history',discovered_bases:'Training maxes found in workouts'};
const MEAN={pass:['var(--p)','checks out'],review_required:['var(--err)','needs a look'],not_available:['var(--ol)','can’t be checked (older data)']};
export class DataAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={csv:null,busyCsv:false,toast:''};this.counts=null;this.csvGeneration=0;this.alive=true;}
    mount(){this.alive=true;this.setState({busyCsv:false});void this.load();void this.loadCopies();this.unwatch=autoBackups().watch(()=>void this.loadCopies());}
    async loadCopies(){const copies=await autoBackups().list().catch(()=>null);if(this.alive&&copies)this.setState({copies});}
    async load(){
        const h=await this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:1}));
        const g=await this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev}));
        this.counts={workouts:h?.allTotal??h?.total??0,plans:this.screen.library?.length??0,gyms:g?.registry?.gyms?.filter(x=>x.active!==false).length??0};
        this.forceUpdate();
    }
    async csv(){
        if(this.state.busyCsv||this.busy||!this.alive)return;
        const generation=++this.csvGeneration;
        this.setState({busyCsv:true,toast:'Preparing CSV…'});
        // Only a read: if the data has moved on, read again and export that.
        const r=await this.fetch(rev=>this.session.readCsvExport({workspaceRevision:rev,scope:'verified_workout_history'}));
        if(!this.alive||generation!==this.csvGeneration)return;
        if(r?.status!=='csv_export_ready'||r.scope!=='verified_workout_history'||
            r.workspaceRevision!==this.screen.workspaceRevision||typeof r.csv!=='string'){
            this.setState({busyCsv:false,toast:'CSV not exported · '+String(r?.reason??'stale or invalid export').toLowerCase().replace(/_/g,' ')});
            return;
        }
        let url;
        try{
            url=URL.createObjectURL(new Blob([r.csv],{type:r.mediaType}));
            const a=document.createElement('a');a.href=url;a.download=r.filename;
            document.body.appendChild(a);try{a.click();}finally{a.remove();}
            if(this.state.csv)URL.revokeObjectURL(this.state.csv);
            this.setState({csv:url,busyCsv:false,toast:'CSV exported · '+r.rowCount+' sets'});
        }catch{
            if(url)URL.revokeObjectURL(url);
            this.setState({busyCsv:false,toast:'Could not offer the CSV download.'});
        }
    }
    async check(){
        this.setState({test:{busy:true}});
        const r=await this.fetch(rev=>this.session.readProgramIntegrity({workspaceRevision:rev}));
        this.setState({test:r?.status==='program_integrity_ready'?{r}:{err:r?.reason}});
    }
    // Workouts from this app's own CSV, Hevy, Strong or another app
    // (rewrite-engine/history-file.mjs, as Android imports them): what the file
    // holds shows first, and nothing is added before the lifter's yes.
    pickCsv(){
        if(!this.alive||this.busy||this.state.busyCsv)return;
        const generation=++this.csvGeneration;
        const i=document.createElement('input');i.type='file';i.accept='.csv,.txt,text/csv,text/plain';
        i.onchange=async()=>{const f=i.files?.[0];if(!f||!this.alive||generation!==this.csvGeneration)return;
            if(f.size>8*1024*1024){this.setState({toast:'That file is larger than 8 MB'});return;}
            let text;try{text=await f.text();}catch{if(this.alive&&generation===this.csvGeneration)this.setState({toast:'Could not read that file.'});return;}
            if(this.alive&&generation===this.csvGeneration)await this.readFile({text,unit:null});};
        i.click();
    }
    async readFile({text,unit}){
        const generation=this.csvGeneration;
        const r=await this.run(()=>this.fetch(()=>readHistoryFile(this.session,{text,unit})),{refresh:false});
        if(!this.alive||generation!==this.csvGeneration)return;
        if(r?.reason==='UNIT_REQUIRED'||r?.status==='history_file_ready'&&r.workouts)this.setState({importing:{r,text,unit},toast:''});
        else this.setState({importing:null,toast:r?.status==='history_file_ready'?'Every workout in this file is already in your history.':r?.message??'This file can’t be imported.'});
    }
    async addFile(){
        const I=this.state.importing;if(!I||!this.alive||this.busy)return;
        const a=await this.run(()=>this.fetch(()=>importHistoryFile(this.session,{text:I.text,unit:I.unit,fingerprint:I.r.fingerprint})));
        if(!this.alive)return;
        this.setState({importing:null,toast:a?.status==='history_file_imported'?'Added '+plural(a.workouts,'workout')+' from '+a.label+' to your history':a?.message??'Not imported. Try again.'});
        await this.load();
    }
    // An automatic copy put back: what it holds shows first, and what is here
    // now is kept as a copy of its own before anything changes.
    async openCopy(row){
        if(this.busy)return;
        this.setState({copy:{row,busy:'Reading this copy…'},toast:''});
        const r=await autoBackups().review(this.session,row.id).catch(()=>null);
        if(!this.alive||this.state.copy?.row!==row)return;
        this.setState({copy:r?.status==='copy_review'?{row,review:r.review}:{row,no:r?.reason==='WORKOUT_OPEN'?'Finish or discard the workout you have open first.':'This copy can’t be read, so nothing was changed.'}});
    }
    async putBack(){
        const C=this.state.copy;if(!C?.review||C.busy||this.busy)return;
        this.setState({copy:{...C,busy:'Restoring…'}});
        const r=await this.run(()=>autoBackups().restore(this.session,{id:C.row.id,review:C.review}).catch(e=>({status:'copy_not_restored',reason:String(e?.message??e)})));
        if(!this.alive)return;
        const ok=r?.status==='copy_restored';
        this.setState({copy:null,toast:ok?'Restored '+C.row.title+'. What was here before is in the list, so you can go back.':r?.reason==='WORKOUT_OPEN'?'Finish or discard the workout you have open first.':'Not restored. Your data is as it was.'});
        await Promise.all([this.load(),this.loadCopies()]);
    }
    copySheet(C){
        const close=()=>{if(C.busy!=='Restoring…')this.setState({copy:null});},a=C.review?.proposal?.after??{},b=C.review?.proposal?.before??{};
        const line=x=>[plural(x.finishedWorkouts??0,'workout'),plural(x.plans??0,'program')].join(' · ');
        return h(Sheet,{title:'Restore '+C.row.title+'?',onClose:close},
            C.no?h('div',{role:'alert'},C.no):!C.review?h('div',{className:'hint'},C.busy):h('div',{style:{display:'flex',flexDirection:'column',gap:10}},
                h('div',null,h('b',null,'This copy: '),line(a)),h('div',null,h('b',null,'On this device now: '),line(b)),
                h('div',{className:'hint'},'Everything here is replaced by the copy. What is here now is kept in the list first, so you can go back.')),
            h('div',{className:'nx-pacts'},h('button',{type:'button',className:'nx-btn','data-kind':'out',disabled:C.busy==='Restoring…',onClick:close},C.no?'Close':'Cancel'),
                C.review&&h('button',{type:'button',className:'nx-btn','data-full':'','data-copy-restore':'',disabled:!!C.busy,onClick:()=>void this.putBack()},C.busy??'Restore')));
    }
    overlay(){
        if(this.state.copy)return this.copySheet(this.state.copy);
        const I=this.state.importing;if(!I)return null;
        const r=I.r,close=()=>this.setState({importing:null}),btn=(label,onClick,kind)=>h('button',{type:'button',className:'nx-btn','data-kind':kind,'data-full':kind?undefined:'',disabled:this.busy,onClick},label);
        if(r.reason==='UNIT_REQUIRED')return h(Sheet,{title:'Pounds or kilograms?',onClose:close},h('div',{className:'hint'},r.label+'’s file doesn’t say which unit the weights are in.'),
            h('div',{className:'nx-pacts'},btn('Kilograms',()=>void this.readFile({text:I.text,unit:'kg'}),'tonal'),btn('Pounds',()=>void this.readFile({text:I.text,unit:'lb'}),'tonal')));
        const day=d=>new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
        return h(Sheet,{title:'Add '+plural(r.workouts,'workout')+'?',onClose:close},
            h('div',null,'From '+r.label+': '+plural(r.sets,'set')+(r.from?', '+day(r.from)+(r.to===r.from?'':' to '+day(r.to)):'')+'.'),
            r.known>0&&h('div',null,plural(r.known,'workout')+' already in your history '+(r.known===1?'stays as it is.':'stay as they are.')),
            r.skipped>0&&h('div',null,plural(r.skipped,'row')+' without a weight and reps, like cardio, '+(r.skipped===1?'is':'are')+' left out.'),
            h('div',{className:'hint'},'They show in History under Imported. Your program’s weights still come only from sets you log here.'),
            h('div',{className:'nx-pacts'},btn('Cancel',close,'out'),btn('Add',()=>void this.addFile())));
    }
    unmount(){this.alive=false;this.unwatch?.();this.csvGeneration++;if(this.state.csv)URL.revokeObjectURL(this.state.csv);this.state={...this.state,csv:null,importing:null,copy:null,busyCsv:false};}
    testVals(T){
        if(!T)return {testSub:'Reads your programs and workouts. Changes nothing.',testCta:'Run',testRows:[]};
        if(T.busy)return {testSub:'Checking…',testCta:'',testRows:[]};
        if(T.err)return {testSub:'Couldn’t run the check · '+String(T.err).slice(0,80).toLowerCase().replace(/_/g,' '),testCta:'Retry',testRows:[]};
        const r=T.r,sm=r.summary,lib=this.screen.library??[];
        const rows=[{p:null,c:r.workspace},...r.plans.flatMap(p=>p.checks.map(c=>({p:p.planId,c})))];
        return {testSub:sm.needsReview?sm.needsReview+' need a look · '+sm.passed+' check out':'All '+sm.passed+' checks pass'+(sm.unavailable?' · '+sm.unavailable+' can’t be checked':''),testCta:'Run again',
            testRows:rows.map(({p,c})=>({c:MEAN[c.status]?.[0]??'var(--ol)',t:(p?(lib.find(x=>x.id===p)?.name??'Program')+' · ':'')+(CHECK[c.kind]??c.kind.replace(/_/g,' '))+': '+(MEAN[c.status]?.[1]??c.status)}))};
    }
    renderVals(){
        const S=this.state,c=this.counts,set=o=>this.setState(o);
        return {
            bkTitle:'Encrypted backup',bkCta:'Back up now',backup:()=>this.ctx.go('BackupRestore',{tab:'backup'}),
            bkSub:c?[c.workouts+' workout'+(c.workouts===1?'':'s'),c.plans+' program'+(c.plans===1?'':'s'),c.gyms+' gym'+(c.gyms===1?'':'s'),'injury journal · settings. Encrypted with your passphrase.'].join(' · '):'Encrypted with your passphrase.',
            openRestore:()=>this.ctx.go('BackupRestore',{tab:'restore'}),restoreOpen:false,restored:false,doRestore:()=>{},undoRestore:()=>{},
            back:()=>this.ctx.go('back'),reminders:()=>this.ctx.go('Reminders'),copies:S.copies??null,openCopy:r=>void this.openCopy(r),
            csv:()=>void this.csv(),csvIn:()=>this.pickCsv(),
            csvInSub:'From Hevy, Strong, Boostcamp or this app · you see what’s in the file first',share:()=>this.ctx.go('ProgramLibrary',{tab:2}),
            engTitle:'Pursuit training engine',engSub:'Stable · plans, progression and history run on this device',engPending:false,
            ...this.testVals(S.test),runTest:()=>void this.check(),
            deadOn:!!S.toast,deadMsg:S.toast,deadHide:()=>set({toast:''})
        };
    }
}
