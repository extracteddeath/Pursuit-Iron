import {createElement} from 'react';
import {createRoot} from 'react-dom/client';
import {RewriteTrainingScreen} from './browser-training-view.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {fingerprint} from './plan-operations.mjs';
import {compileTechnique} from './technique-policy.mjs';
import {issueWorkout,reduceWorkout,restoreWorkout} from './session-runtime.mjs';
import {captureWorkoutClock,projectWorkoutDuration} from './workout-clock.mjs';
import {reviewScheduledRestAlert,reviewScheduledWorkoutClock} from './scheduled-workout.mjs';
import {createEncryptedWorkspaceBackup} from './workspace-backup.mjs';

export async function verifyMountedEffortRecovery(issued,today){
    const check=(ok,label)=>{if(!ok)throw Error('mounted effort recovery: '+label);};
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const issuance=structuredClone(issued.activeWorkout.issuance),exercise=issuance.exercises[0];
    const protocol=compileTechnique(EXERCISES.find(e=>e.id===exercise.identity.exerciseId),
        'hypertrophy_isolation','hypertrophy_accumulation','advanced','drop_set').proposal;
    exercise.technique={protocol,inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:2.5}};
    let active=issueWorkout(issuance).state;
    for(const row of active.rows){
        const result=reduceWorkout(active,{id:'performed-'+row.id,type:'complete',workoutId:active.workoutId,
            expectedRevision:active.revision,at:active.lastEventAt+1000,rowId:row.id,
            actual:{load:40,reps:12,rir:1,unit:'lb',rirSource:'prefilled'}});
        check(result.status==='session_ready','fixture actual');active=result.state;
    }
    let sample={wallMs:active.lastEventAt,elapsedMs:1000,timebaseId:'before-interruption'};
    const before={...structuredClone(issued),revision:issued.revision+active.revision,activeWorkout:structuredClone(active),
        workoutClockAnchor:captureWorkoutClock(active,sample).anchor};
    delete before.activeWorkout.issuance.effortEvidencePolicy;
    const previous=reviewScheduledRestAlert({...before,activeWorkout:active},sample).activeAlert;
    const blocked=reviewScheduledRestAlert(before,sample,previous);
    check(previous&&blocked.cancelAlertId===previous.id&&blocked.schedule===null,'original alert cancelled');
    check((await createEncryptedWorkspaceBackup(before,'synthetic recovery passphrase')).reason==='ACTIVE_WORKOUT_BACKUP_REVIEW_REQUIRED','active export refused');
    const key='pi-test-recovery-'+crypto.randomUUID();
    const read=()=>JSON.parse(sessionStorage.getItem(key));
    let attempts=0,writes=0,serial=0,screenReads=0;
    const store={read:async()=>read(),async compareAndSwap(expected,next){
        const prior=read();attempts++;
        check(expected.revision===prior.revision&&expected.fingerprint===await fingerprint(prior),'exact CAS');
        sessionStorage.setItem(key,JSON.stringify(next));writes++;
        if(writes===1)throw Error('Fixture lost acknowledgement after commit');
        return true;
    }};
    const host=document.createElement('div');document.body.append(host);
    let root;
    const mount=()=>{
        const session=createTrainingScreenSession(createBrowserTrainingController(store),{
            today:()=>today,clock:()=>({...sample}),newId:()=> 'mounted-recovery-'+(++serial)});
        const observed={...session,async read(){const result=await session.read();screenReads++;return result;}};
        root=createRoot(host);root.render(createElement(RewriteTrainingScreen,{session:observed}));
    };
    const wait=async(fn,label)=>{
        const end=performance.now()+10000;
        while(performance.now()<end){const hit=fn();if(hit)return hit;await new Promise(r=>setTimeout(r,25));}
        throw Error('mounted recovery '+label+' '+host.textContent.slice(0,350));
    };
    const button=label=>[...host.querySelectorAll('button')].find(b=>!b.disabled&&b.textContent===label);
    try{
        sessionStorage.setItem(key,JSON.stringify(before));mount();
        const firstCheck=await wait(()=>button('Check again'),'initial consent'),initialReads=screenReads;
        firstCheck.click();
        const confirm=await wait(()=>screenReads>initialReads&&host.querySelector('main[aria-busy="false"]')&&button('Confirm and resume'),'readonly check');
        check(attempts===0&&same(read(),before)&&!host.querySelector('[data-workout-header]'),'no approval bypass');
        confirm.click();
        await wait(()=>writes===1&&button('Check again')&&host.querySelector('main[aria-busy="false"]'),'lost acknowledgement');
        const repaired=read();
        const expected={...before,revision:before.revision+1,activeWorkout:active};
        check(await fingerprint(repaired)===await fingerprint(expected),'exact canonical repaired workspace');
        check(same(repaired.workoutClockAnchor,before.workoutClockAnchor),'exact original anchor');
        sample={wallMs:sample.wallMs+3600000,elapsedMs:12,timebaseId:'after-interruption'};
        button('Check again').click();
        const restart=await wait(()=>host.querySelector('[data-workout-header]')&&button('Restart remaining rest'),'logger and clock choice');
        check(attempts===1&&writes===1&&!host.querySelector('[data-rest-alert]'),'read-only resume, no stale alert');
        restart.click();
        await wait(()=>host.querySelector('[data-workout-duration-incomplete="true"]'),'measured duration resumed');
        const done=read(),clock=reviewScheduledWorkoutClock(done,sample);
        check(attempts===2&&writes===2&&clock.status==='workout_clock_ready'&&clock.durationIncomplete&&
            clock.durationMs===projectWorkoutDuration(active,active.lastEventAt).durationMs,'one clock commit excludes unknown hour');
        check(same(done.activeWorkout.rows,active.rows)&&await fingerprint(done.activeWorkout.issuance)===await fingerprint(active.issuance)&&
            same(done.plans,before.plans)&&same(done.history,before.history)&&same(done.coachingReceipts,before.coachingReceipts)&&
            same(done.finishedWorkouts,before.finishedWorkouts),'exact prescriptions, actuals and history');
        check(same(restoreWorkout(done.activeWorkout).state,done.activeWorkout),'exact event replay');
        root.unmount();root=null;mount();
        await wait(()=>host.querySelector('[data-workout-header]')&&host.querySelector('[data-workout-duration-incomplete="true"]'),'cold logger');
        check(!host.querySelector('[data-rest-alert]')&&attempts===2&&same(read(),done),'cold read only');
        console.log('M3E_MOUNTED_EFFORT_CLOCK_RECOVERY',JSON.stringify({checkAgain:true,consent:true,lostAcknowledgement:true,
            effortWrites:1,clockWrites:1,exactOriginalAnchor:true,unknownHourExcluded:true,staleAlertAbsent:true,exactHistory:true,coldLogger:true}));
    }finally{root?.unmount();host.remove();sessionStorage.removeItem(key);}
}
