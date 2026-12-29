// Automatic backups on the web (rewrite-engine/auto-backup-plan.mjs decides
// when a copy is made and which stay). A copy is the engine's own encrypted
// backup, made with a key kept beside it, so putting one back goes through the
// same checks and review as a backup file. Copies live in a database of their
// own, away from the training data, so nothing here can touch it.
import {copiesToKeep,copyDue,backupList} from '../../rewrite-engine/auto-backup-plan.mjs';

export const AUTO_BACKUP_DB='pursuit-iron-auto-backups-v1',LAST_FILE_KEY='pi:last-backup-file';
const STORE='copies',META='about';

// {all(),get(id),put(record),remove(ids)}: all() leaves the backup bytes out.
export function browserCopies(indexedDB=globalThis.indexedDB){
    let opened=null;
    const open=()=>opened??=new Promise((resolve,reject)=>{
        const q=indexedDB.open(AUTO_BACKUP_DB,1);
        q.onupgradeneeded=()=>{q.result.createObjectStore(STORE,{keyPath:'id'});q.result.createObjectStore(META,{keyPath:'id'});};
        q.onsuccess=()=>{q.result.onversionchange=()=>{q.result.close();opened=null;};resolve(q.result);};
        q.onerror=()=>{opened=null;reject(q.error);};
    });
    // One transaction over both stores, so a list never names a copy that isn't there.
    const run=async(mode,work)=>{const db=await open();return new Promise((resolve,reject)=>{
        const tx=db.transaction([STORE,META],mode);let out;
        work(tx.objectStore(STORE),tx.objectStore(META),r=>{out=r;});
        tx.oncomplete=()=>resolve(out);tx.onabort=()=>reject(tx.error??new Error('BACKUP_COPY_NOT_SAVED'));});};
    return {
        all:()=>run('readonly',(c,m,done)=>{m.getAll().onsuccess=e=>done(e.target.result);}),
        get:id=>run('readonly',(c,m,done)=>{c.get(id).onsuccess=e=>done(e.target.result??null);}),
        put:({backup,password,...about})=>run('readwrite',(c,m)=>{c.put({id:about.id,backup,password});m.put(about);}),
        remove:ids=>run('readwrite',(c,m)=>{for(const id of ids){c.delete(id);m.delete(id);}})
    };
}
const civil=at=>{const d=new Date(at),p=x=>String(x).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());};
const clock=at=>new Date(at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
const newKey=()=>Array.from(globalThis.crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const full=e=>e?.name==='QuotaExceededError';

export function createAutoBackups({copies=browserCopies(),storage=globalThis.localStorage,now=()=>Date.now()}={}){
    let failed=null,working=Promise.resolve();const watchers=new Set();
    const one=f=>{const r=working.then(f,f);working=r.catch(()=>{});return r;};
    const lastFile=()=>{try{const v=storage?.getItem(LAST_FILE_KEY);return /^\d{4}-\d{2}-\d{2}$/.test(v??'')?v:null;}catch{return null;}};
    const make=async(session,kind,screen)=>{
        const password=newKey(),r=await session.exportBackup({workspaceRevision:screen.workspaceRevision,password});
        if(r?.status!=='encrypted_backup_ready')return {status:'copy_not_made',reason:r?.reason??'REFUSED'};
        const at=now(),day=civil(at);
        return {status:'copy_made',record:{id:kind==='day'?'day-'+day:'restore-'+at,kind,day,at,workouts:r.summary.finishedWorkouts,programs:r.summary.plans,
            revision:screen.workspaceRevision,backup:r.backup,password}};
    };
    const prune=async()=>{const all=await copies.all(),keep=new Set(copiesToKeep(all)),gone=all.filter(c=>!keep.has(c.id)).map(c=>c.id);if(gone.length)await copies.remove(gone);};
    const save=async record=>{
        try{await copies.put(record);}
        catch(e){
            // Full: the oldest day's copy makes room, never what was here before a restore.
            const old=(await copies.all()).filter(c=>c.kind==='day'&&c.id!==record.id).sort((a,b)=>a.at-b.at)[0];
            if(!full(e)||!old)throw e;
            await copies.remove([old.id]);await copies.put(record);
        }
        await prune();
    };
    const sessionReady=s=>['training_screen_ready','training_screen_selection_required'].includes(s?.status)&&!s.selectionLocked;
    return {
        // Calls f after each copy made or failed; returns how to stop.
        watch(f){watchers.add(f);return ()=>watchers.delete(f);},
        // Today's copy, when one is due (copyDue). Never during a workout.
        keepToday:session=>one(async()=>{
            try{
                const s=await session.read();
                if(!sessionReady(s))return {status:'copy_not_due'};
                const all=await copies.all(),last=all.filter(c=>c.kind==='day').sort((a,b)=>b.at-a.at)[0]??null;
                if(last?.revision===s.workspaceRevision)return {status:'copy_not_due'};
                const h=await session.readHistory({workspaceRevision:s.workspaceRevision,limit:1}),workouts=h?.allTotal??h?.total??0;
                if(!copyDue({last,today:civil(now()),at:now(),workouts,programs:s.library?.length??0}))return {status:'copy_not_due'};
                const r=await make(session,'day',s);
                if(r.status==='copy_made'){await save(r.record);failed=null;for(const f of watchers)f();}
                return {status:r.status,reason:r.reason};
            }catch(e){failed=full(e)?'This device is out of space, so the last copy wasn’t saved.':'The last copy couldn’t be saved on this device.';for(const f of watchers)f();return {status:'copy_not_made',reason:String(e?.message??e)};}
        }),
        async list(){
            let all=[];try{all=await copies.all();}catch{failed??='Copies can’t be kept in this browser window.';}
            return {...backupList({copies:all,today:civil(now()),lastFile:lastFile(),times:Object.fromEntries(all.map(c=>[c.id,clock(c.at)]))}),failed};
        },
        fileSaved(){try{storage?.setItem(LAST_FILE_KEY,civil(now()));}catch{/* private window */}},
        // What putting a copy back would change, before anything does.
        review:(session,id)=>one(async()=>{
            const c=await copies.get(id);if(!c)return {status:'copy_unavailable'};
            const s=await session.read();if(!sessionReady(s))return {status:'copy_unavailable',reason:'WORKOUT_OPEN'};
            const r=await session.reviewRestore({workspaceRevision:s.workspaceRevision,backup:c.backup,password:c.password});
            return r?.status==='workspace_restore_review'?{status:'copy_review',id,review:r}:{status:'copy_unavailable',reason:r?.reason??'REFUSED'};
        }),
        // Keeps what is here now as a copy first, then puts the reviewed one back.
        restore:(session,{id,review})=>one(async()=>{
            const c=await copies.get(id),s=await session.read();
            if(!c||!sessionReady(s))return {status:'copy_not_restored',reason:'WORKOUT_OPEN'};
            const mine=await make(session,'restore',s);
            if(mine.status!=='copy_made')return {status:'copy_not_restored',reason:mine.reason};
            await copies.put(mine.record);
            const r=await session.acceptRestore({workspaceRevision:s.workspaceRevision,backup:c.backup,password:c.password,safetyBackup:mine.record.backup,safetyPassword:mine.record.password,
                fingerprint:review.approvalFingerprint,accepted:true,safetySaved:true});
            // Not restored: the copy of what is here is the same as what is still here.
            if(r?.status!=='workspace_restored'){if(r?.reason!=='RESTORE_PERSISTENCE_RESULT_UNKNOWN')await copies.remove([mine.record.id]);return {status:'copy_not_restored',reason:r?.reason??'REFUSED'};}
            await prune();
            return {status:'copy_restored',summary:r.summary,back:mine.record.id};
        })
    };
}
let shared=null;
export const autoBackups=()=>shared??=createAutoBackups();
