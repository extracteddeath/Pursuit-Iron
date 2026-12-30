// Backup and restore — board BackupRestore (spec board; Back up / Restore tabs).
// Engine contract (workspace-backup):
//   Back up: exportBackup({workspaceRevision,password}) → encrypted bytes the
//     athlete downloads. 12+ character passphrase; a lost one can't be recovered.
//   Restore REPLACES the workspace (no merge): reviewRestore → before/after
//     coverage; the athlete must prepare and download a safety copy of this
//     device (exportBackup with its own passphrase) and confirm it's saved;
//     acceptRestore({…,safetyBackup,safetyPassword,fingerprint,accepted,safetySaved}).
//   verifyEncryptedWorkspaceBackup checks a file without restoring.
import {autoBackups} from '../models/auto-backups.mjs';
import {Adapter} from '../board.js';
import {verifyEncryptedWorkspaceBackup} from '../../rewrite-engine/workspace-backup.mjs';

const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const LABEL={plans:'Programs',weeks:'Program weeks',finishedWorkouts:'Workouts',receipts:'Progression records',notes:'Notes',
    exerciseFeedbackRecords:'Exercise feedback',injuryReports:'Injury reports',activeInjuries:'Active injuries',savedFreestyleRoutines:'Saved routines',
    bodyMeasurements:'Body measurements',originalArchivePresent:'Old app archive',originalHistoryRecords:'Old app history (reference)'};
const COVER={plans:'Programs',finishedWorkouts:'Workouts',coachingReceipts:'Progression records',history:'Other history',trainingNotes:'Notes',
    exerciseFeedbackEvents:'Exercise feedback',freestyleRoutines:'Saved routines',freestyleRoutineEvents:'Saved routines',profileEvents:'Profile and settings',
    injuryEvents:'Injury journal',bodyEvents:'Body measurements',gymEvents:'Gyms',personalExerciseEvents:'Your exercises'};
const camel=k=>k.replace(/([A-Z])/g,' $1').toLowerCase().replace(/^./,c=>c.toUpperCase());
const okPass=s=>s.length>=12&&s.length<=1024;
const rows=sum=>Object.entries(sum??{}).filter(([k,v])=>LABEL[k]&&v!==0&&v!==false).map(([k,v])=>({k:LABEL[k],v:typeof v==='boolean'?'yes':String(v)}));
const blob=bytes=>URL.createObjectURL(new Blob([bytes],{type:'application/json'}));
const stamp=()=>new Date().toISOString().slice(0,10);

export class BackupRestoreAdapter extends Adapter{
    constructor(ctx){super(ctx);
        this.state={tab:this.ctx.params?.tab==='restore'?1:0,pass:'',bk:null,bkOffered:false,file:null,fileName:'',rpass:'',msg:null,
            rev:null,spass:'',safe:null,saved:false,done:null,toast:''};}
    unmount(){for(const u of [this.state.bk?.url,this.state.safe?.url])if(u)URL.revokeObjectURL(u);try{this.session.cancelRestore?.();}catch{}}
    async prepare(){const S=this.state;
        if(!okPass(S.pass)){this.setState({toast:'Use a passphrase of 12 or more characters'});return;}
        const r=await this.run(()=>this.session.exportBackup({workspaceRevision:this.screen.workspaceRevision,password:S.pass}),{refresh:false});
        if(r?.status!=='encrypted_backup_ready'){this.setState({toast:r?.reason==='INACTIVE_BACKUP_VIEW_REQUIRED'?'Finish your workout before backing up':'Backup not prepared · '+words(r?.reason)});return;}
        if(S.bk?.url)URL.revokeObjectURL(S.bk.url);
        this.setState({pass:'',bk:{url:blob(r.backup),summary:r.summary,name:'pursuit-iron-backup-'+stamp()+'.json'},bkOffered:false});
    }
    resetReview(){if(this.state.safe?.url)URL.revokeObjectURL(this.state.safe.url);try{this.session.cancelRestore?.();}catch{}
        this.setState({rev:null,safe:null,saved:false,spass:''});}
    async pick(e){const f=e.target.files?.[0];this.resetReview();
        if(!f){this.setState({file:null,fileName:''});return;}
        if(f.size>45*1024*1024){this.setState({file:null,fileName:'',msg:{t:'That file is too large to be a Pursuit backup.',err:true}});return;}
        try{const bytes=await f.text();this.setState({file:bytes,fileName:f.name,msg:null,done:null});}
        catch{this.setState({file:null,fileName:'',msg:{t:'Couldn’t read that file.',err:true}});}
    }
    async verify(){const S=this.state;if(!S.file||!okPass(S.rpass))return;
        this.setState({msg:{t:'Checking…'}});
        let v;try{v=await verifyEncryptedWorkspaceBackup(S.file,S.rpass);}catch{v=null;}
        this.setState({msg:v?.status==='encrypted_backup_verified'?{t:'This backup opens and passes its integrity checks ('+(v.summary.finishedWorkouts??0)+' workouts, '+(v.summary.plans??0)+' programs). Nothing was restored.'}:
            {t:'That passphrase doesn’t open this file, or the file is damaged. Nothing was restored.',err:true}});
    }
    async review(){const S=this.state;if(!S.file||!okPass(S.rpass)){this.setState({toast:'Choose a file and enter its passphrase'});return;}
        this.resetReview();
        const r=await this.run(()=>this.session.reviewRestore({workspaceRevision:this.screen.workspaceRevision,backup:S.file,password:S.rpass}),{refresh:false});
        if(r?.status==='workspace_restore_review')this.setState({rev:r,msg:null});
        else this.setState({msg:{t:r?.reason==='INACTIVE_RESTORE_VIEW_REQUIRED'?'Finish your workout before restoring.':
            /PASSWORD|DECRYPT|BACKUP_UNRESOLVED|INTEGRITY/.test(r?.reason??'')?'That passphrase doesn’t open this backup, or the file is damaged.':'Can’t restore this backup here · '+words(r?.reason),err:true}});
    }
    async safety(){const S=this.state;if(!okPass(S.spass)){this.setState({toast:'Use a passphrase of 12 or more characters'});return;}
        const r=await this.run(()=>this.session.exportBackup({workspaceRevision:this.screen.workspaceRevision,password:S.spass}),{refresh:false});
        if(r?.status!=='encrypted_backup_ready'){this.setState({toast:'Safety copy not prepared · '+words(r?.reason)});return;}
        if(S.safe?.url)URL.revokeObjectURL(S.safe.url);
        this.setState({safe:{url:blob(r.backup),backup:r.backup,password:S.spass,name:'pursuit-iron-safety-'+stamp()+'.json',offered:false},saved:false});
    }
    async replace(){const S=this.state;
        if(!S.safe||!S.saved){this.setState({toast:'Save the safety copy first'});return;}
        const r=await this.run(()=>this.session.acceptRestore({workspaceRevision:this.screen.workspaceRevision,backup:S.file,password:S.rpass,
            safetyBackup:S.safe.backup,safetyPassword:S.safe.password,fingerprint:S.rev.approvalFingerprint,accepted:true,safetySaved:true}));
        if(r?.status==='workspace_restored'){const after=S.rev.proposal.after;this.resetReview();
            this.setState({done:after,file:null,fileName:'',rpass:'',toast:'Restored'});return;}
        if(r?.reason!=='RESTORE_PERSISTENCE_RESULT_UNKNOWN')this.resetReview();
        this.setState({msg:{t:r?.reason==='RESTORE_PERSISTENCE_RESULT_UNKNOWN'?'The device didn’t confirm the restore. Reopen the app before trying again; your safety copy is saved.':
            'Not restored · '+words(r?.reason)+'. Nothing changed.',err:true}});
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),rv=S.rev?.proposal;
        const cover=(rv?.replacementCoverage??[]).filter(c=>c.current||c.replacement).map(c=>({k:COVER[c.key]??camel(c.key),v:c.current+' → '+c.replacement+(c.currentNotIdentical?' · '+c.currentNotIdentical+' here not in backup':'')}));
        const canReplace=!!S.safe&&S.saved;
        return {
            st:{},stl:[],sub:S.tab===0?'Encrypted, on this device':'Nothing changes until you confirm',
            tabs:['Back up','Restore'].map((t,k)=>({t,on:k===S.tab?'true':'false',bg:k===S.tab?'var(--s)':'transparent',pick:()=>set({tab:k})})),
            tab0:S.tab===0,tab1:S.tab===1,
            bkNote:'Includes programs, workouts, notes, injuries and settings. Keep the file and its passphrase separately: a lost passphrase can’t be recovered.',
            pass:S.pass,setPass:e=>this.setState({pass:e.target.value}),bkPassLbl:'Backup passphrase (12+ characters)',
            prepare:()=>void this.prepare(),prepareLbl:S.bk?'Prepare a new backup':'Prepare backup',
            bkReady:!!S.bk,bkRows:rows(S.bk?.summary),bkUrl:S.bk?.url??'',bkName:S.bk?.name??'',bkDl:S.bkOffered?'Downloaded · download again':'Download backup',bkUrlOffered:()=>{autoBackups().fileSaved();set({bkOffered:true});},
            fileLbl:S.fileName?S.fileName+' · change':'Choose file',pickFile:e=>void this.pick(e),fileOn:!!S.file,
            rpass:S.rpass,setRpass:e=>{this.resetReview();this.setState({rpass:e.target.value,msg:null});},rPassLbl:'Passphrase for this backup',
            reviewR:()=>void this.review(),reviewLbl:'Review restore',verify:()=>void this.verify(),verifyLbl:'Check file only',
            rMsgOn:!!S.msg,rMsg:S.msg?.t??'',rMsgFg:S.msg?.err?'var(--err)':'var(--osv)',
            revOn:!!rv&&!S.done,
            revNote:rv?.freshDeviceAdoption?'This device has no training saved, so it adopts the backup’s data. The other device is unchanged.':'Restore doesn’t merge: everything on this device is replaced by the backup.',
            revRows:cover.length?cover:[...rows(rv?.after)],
            spass:S.spass,setSpass:e=>this.setState({spass:e.target.value,safe:null,saved:false}),sPassLbl:'Safety copy passphrase (12+ characters)',
            prepSafe:()=>void this.safety(),safeLbl:S.safe?'Prepare again':'Prepare safety copy',
            sReady:!!S.safe,sUrl:S.safe?.url??'',sName:S.safe?.name??'',sDl:S.safe?.offered?'Downloaded · download again':'Download safety copy',
            sUrlOffered:()=>set({safe:{...S.safe,offered:true}}),
            saved:S.saved,setSaved:e=>this.setState({saved:!!e.target.checked&&!!S.safe?.offered}),
            cancel:()=>{this.resetReview();this.setState({msg:{t:'Restore cancelled. Nothing changed.'}});},
            replace:()=>void this.replace(),replaceDis:canReplace?'false':'true',replaceLbl:'Replace with this backup',
            replaceBg:canReplace?'var(--p)':'var(--sch)',replaceFg:canReplace?'var(--op)':'var(--osv)',
            doneOn:!!S.done,doneRows:rows(S.done),
            toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})
        };
    }
}
