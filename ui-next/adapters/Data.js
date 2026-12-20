// Data and backup — board Data.
// Backup / restore open the BackupRestore board (engine restore replaces the
// workspace after a saved safety copy; there is no in-place merge or undo).
// CSV export uses the engine's complete revision-bound, formula-safe packet.
// "Check my programs" runs readProgramIntegrity (read-only; never repairs).
// CSV import (ba7e0b32) adds the app's own export as reference-only history after
// a reviewed preview (never coaching receipts). Engine channels have no API yet.
import {Adapter} from '../board.js';

const CSV_WHY={CSV_EXPORT_HEADER_REQUIRED:'Only CSV files exported from Pursuit can be imported.',CSV_COLUMN_COUNT:'This file’s columns don’t match a Pursuit export.',
    CSV_INVALID_SET:'A row in this file isn’t a valid set.',CSV_SIZE_LIMIT:'That file is larger than 8 MB.',CSV_IMPORT_VIEW_STALE_OR_ACTIVE:'Finish your workout before importing.'};
const CHECK={workspace:'Your saved data',plan_structure:'Program structure',construction_recipe:'How the program was built',finished_workouts:'Logged workouts',
    active_workout:'Workout in progress',calendar:'Calendar links',unlinked_history:'Older history',discovered_bases:'Training maxes found in workouts'};
const MEAN={pass:['var(--p)','checks out'],review_required:['var(--err)','needs a look'],not_available:['var(--ol)','can’t be checked (older data)']};
export class DataAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={csv:null,busyCsv:false,toast:''};this.counts=null;this.csvGeneration=0;this.alive=true;}
    mount(){this.alive=true;this.setState({busyCsv:false});void this.load();}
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
        const r=await this.run(()=>this.session.readCsvExport({
            workspaceRevision:this.screen.workspaceRevision,scope:'verified_workout_history'
        }),{refresh:false});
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
    pickCsv(){
        if(!this.alive||this.busy||this.state.busyCsv)return;
        const generation=++this.csvGeneration;
        this.session.invalidateCsvHistoryReview?.();this.setState({csvRev:null});
        const i=document.createElement('input');i.type='file';i.accept='.csv,text/csv';
        i.onchange=async()=>{const f=i.files?.[0];if(!f||!this.alive||generation!==this.csvGeneration)return;
            if(f.size>8*1024*1024){this.setState({toast:'That file is larger than 8 MB'});return;}
            let text;try{text=await f.text();}catch{if(this.alive&&generation===this.csvGeneration)this.setState({toast:'Could not read that CSV file.'});return;}
            if(!this.alive||generation!==this.csvGeneration)return;
            const r=await this.run(()=>this.session.reviewCsvHistoryImport({workspaceRevision:this.screen.workspaceRevision,csv:text}),{refresh:false});
            if(!this.alive||generation!==this.csvGeneration)return;
            if(r?.status==='csv_history_import_review')this.setState({csvRev:{r,text,name:f.name},toast:''});
            else if(r?.status==='csv_history_import_unchanged')this.setState({csvRev:null,toast:'Nothing new: every set in '+f.name+' is already here'});
            else this.setState({csvRev:null,toast:CSV_WHY[r?.reason]??('Can’t import this file · '+String(r?.reason??'').toLowerCase().replace(/_/g,' '))});};
        i.click();
    }
    async acceptCsv(){const R=this.state.csvRev;if(!R||!this.alive||this.busy)return;
        if(R.r.proposal.workspaceRevision!==this.screen.workspaceRevision){this.session.invalidateCsvHistoryReview?.();this.setState({csvRev:null,toast:'Data changed. Choose the CSV again to review.'});return;}
        const a=await this.run(()=>this.session.acceptCsvHistoryImport({workspaceRevision:this.screen.workspaceRevision,csv:R.text,fingerprint:R.r.approvalFingerprint,accepted:true}));
        if(!this.alive)return;
        this.setState({csvRev:null,toast:a?.status==='csv_history_import_committed'?'Imported '+a.summary.newRows+' sets as reference history':'Not imported · '+String(a?.reason??'').toLowerCase().replace(/_/g,' ')});
        await this.load();
    }
    unmount(){this.alive=false;this.csvGeneration++;this.session.invalidateCsvHistoryReview?.();if(this.state.csv)URL.revokeObjectURL(this.state.csv);this.state={...this.state,csv:null,csvRev:null,busyCsv:false};}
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
            csv:()=>void this.csv(),csvIn:()=>S.csvRev?void this.acceptCsv():this.pickCsv(),
            csvInSub:S.csvRev?S.csvRev.r.proposal.summary.newRows+' new sets from '+S.csvRev.r.proposal.summary.newWorkouts+' workouts in '+S.csvRev.name+' · tap again to add as reference history (doesn’t change coaching)':'Pursuit CSV exports · preview before anything is added',share:()=>this.ctx.go('ProgramLibrary',{tab:2}),
            engTitle:'Pursuit training engine',engSub:'Stable · plans, progression and history run on this device',engPending:false,
            rbSub:'Old app data stays read-only in backups',rbCta:'',rollback:()=>set({toast:'Your old app data is kept read-only. Restoring it isn’t offered in this version.'}),
            ...this.testVals(S.test),runTest:()=>void this.check(),
            deadOn:!!S.toast,deadMsg:S.toast,deadHide:()=>set({toast:''})
        };
    }
}
