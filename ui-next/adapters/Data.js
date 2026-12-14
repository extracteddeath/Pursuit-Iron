// Data and backup — board Data.
// Backup / restore open the BackupRestore board (engine restore replaces the
// workspace after a saved safety copy; there is no in-place merge or undo).
// CSV export is a read-only file of every logged set from readHistory.
// CSV import, program diagnostics and engine channels have no engine API yet
// (ENGINE-HANDOFF 26): those rows say so instead of pretending.
import {Adapter} from '../board.js';
import {exerciseName} from '../models/today.mjs';

const q=v=>{const s=v==null?'':String(v);return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};

export class DataAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={csv:null,busyCsv:false,toast:''};this.counts=null;}
    mount(){void this.load();}
    async load(){
        const h=await this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:1}));
        const g=await this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev}));
        this.counts={workouts:h?.allTotal??h?.total??0,plans:this.screen.library?.length??0,gyms:g?.registry?.gyms?.filter(x=>x.active!==false).length??0};
        this.forceUpdate();
    }
    async csv(){
        if(this.state.busyCsv)return;this.setState({busyCsv:true,toast:'Preparing CSV…'});
        const lines=[['date','workout','program','exercise','set','kind','status','load','unit','reps','rir','rpe_source'].join(',')];
        const plans=new Map();
        for(let off=0;off<20000;off+=50){
            const h=await this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,offset:off,limit:50}));
            if(h?.status!=='training_history_ready'){this.setState({busyCsv:false,toast:'History unavailable'});return;}
            for(const p of h.historyPlans??[])plans.set(p.id??p.planId,p.name??p.label??'');
            for(const w of h.workouts){const n={};
                for(const r of w.rows){const ex=r.identity.exerciseId;n[ex]=(n[ex]??0)+1;const a=r.actual;
                    lines.push([w.completedDate??new Date(w.finishedAt).toISOString().slice(0,10),w.workoutId,w.planId?plans.get(w.planId)??w.planId:'Quick workout',
                        exerciseName(this.screen,ex),n[ex],r.kind,r.status,a?.load,a?.unit??r.target?.unit,a?.reps,a?.rir,a?.rirSource].map(q).join(','));}}
            if(!h.hasMore)break;
        }
        if(this.state.csv)URL.revokeObjectURL(this.state.csv);
        const url=URL.createObjectURL(new Blob([lines.join('\n')+'\n'],{type:'text/csv'}));
        const a=document.createElement('a');a.href=url;a.download='pursuit-iron-history-'+new Date().toISOString().slice(0,10)+'.csv';document.body.appendChild(a);a.click();a.remove();
        this.setState({csv:url,busyCsv:false,toast:'CSV exported · '+(lines.length-1)+' sets'});
    }
    unmount(){if(this.state.csv)URL.revokeObjectURL(this.state.csv);}
    renderVals(){
        const S=this.state,c=this.counts,set=o=>this.setState(o);
        return {
            bkTitle:'Encrypted backup',bkCta:'Back up now',backup:()=>this.ctx.go('BackupRestore',{tab:'backup'}),
            bkSub:c?[c.workouts+' workout'+(c.workouts===1?'':'s'),c.plans+' program'+(c.plans===1?'':'s'),c.gyms+' gym'+(c.gyms===1?'':'s'),'injury journal · settings. Encrypted with your passphrase.'].join(' · '):'Encrypted with your passphrase.',
            openRestore:()=>this.ctx.go('BackupRestore',{tab:'restore'}),restoreOpen:false,restored:false,doRestore:()=>{},undoRestore:()=>{},
            csv:()=>void this.csv(),csvIn:()=>set({toast:'CSV import isn’t available in this version yet.'}),share:()=>this.ctx.go('ProgramLibrary',{tab:2}),
            engTitle:'Pursuit training engine',engSub:'Stable · plans, progression and history run on this device',engPending:false,
            rbSub:'Old app data stays read-only in backups',rbCta:'',rollback:()=>set({toast:'Your old app data is kept read-only. Restoring it isn’t offered in this version.'}),
            testSub:'Not available in this version yet',testCta:'',testRows:[],runTest:()=>set({toast:'Program checks aren’t available in this version yet.'}),
            deadOn:!!S.toast,deadMsg:S.toast,deadHide:()=>set({toast:''})
        };
    }
}
