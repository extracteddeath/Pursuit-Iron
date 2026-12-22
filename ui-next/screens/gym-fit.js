// "Your program and this gym": lifts the default gym can't do, and one tap to
// rebuild the program for it. The rebuild is a normal builder review of the
// program's own settings (models/gym-fit.mjs); nothing is saved until Create,
// and the current program stays in the library.
import {createElement as h,Fragment,useEffect,useState} from 'react';
import {DetailBar,Scroll,Grp,Li,Note,Button,OutlineButton} from '../kit.js';
import {exerciseName} from '../models/today.mjs';
import {readDefaultGear,programMisfits,choicesForGym,settle} from '../models/gym-fit.mjs';
import {normalizeBuilderChoices} from '../../rewrite-engine/browser-builder-choices.mjs';

const busyNow=screen=>!!(screen?.selectionLocked||screen?.view?.activeWorkout||screen?.freestyleView?.activeWorkout);
// {gym, gear, misfits} for the selected program and default gym; null while
// reading or when there is nothing to compare.
export function useGymFit(session,screen,key=''){
    const [fit,setFit]=useState(null),plan=screen?.view?.plan,id=JSON.stringify([screen?.workspaceRevision,plan?.id,plan?.revision,key]);
    useEffect(()=>{let live=true;
        if(!plan||!session?.readGymDashboard){setFit(null);return;}
        readDefaultGear(session,screen).then(d=>{if(live)setFit(d?{...d,misfits:programMisfits(screen.view,d.gear)}:null);}).catch(()=>{if(live)setFit(null);});
        return ()=>{live=false;};
    },[session,id]);
    return fit;
}
const actions=(...buttons)=>h('div',{style:{display:'grid',gap:10}},...buttons);
const listed=(screen,ids,n=3)=>ids.slice(0,n).map(id=>exerciseName(screen,id)).join(', ')+(ids.length>n?' and '+(ids.length-n)+' more':'');

export function GymFitNotice({session,screen,go}){
    const fit=useGymFit(session,screen);
    if(!fit?.misfits.length||busyNow(screen))return null;
    const n=fit.misfits.length;
    return h('div',{'data-gym-fit':n},h(Note,{icon:'warn',title:n+(n===1?' exercise needs':' exercises need')+' equipment '+fit.gym.label+' doesn’t have',
        actions:h(OutlineButton,{onClick:()=>go('GymFit')},'Fix my program')},listed(screen,fit.misfits)+'.'));
}

export function GymFitScreen({session,screen,go,onBack,onRefresh,toast}){
    const fit=useGymFit(session,screen),[state,setState]=useState({});
    const plan=screen?.view?.plan,q=fit?choicesForGym(screen.view,fit.gear,fit.gym.label):null;
    const dropped=(plan?.preferences?.anchors??[]).filter(a=>q&&!q.anchors.some(x=>x.exerciseId===a.exerciseId&&x.dayId===a.dayId)).map(a=>a.exerciseId);
    const refused='This program can’t be rebuilt with '+(fit?.gym.label??'this gym')+'’s equipment. Build a new one and pick a split that suits it.';
    const review=async()=>{setState({busy:'Building it…'});
        const n=normalizeBuilderChoices(q),s=await settle(()=>session.read());
        const r=n.status==='builder_ready'?await settle(()=>session.reviewCreatePlan({workspaceRevision:s.workspaceRevision,operation:n.operation??q.operation,
            preferences:n.preferences,kind:n.kind,input:n.input,configuration:n.configuration,calendar:n.calendar})):n;
        setState(r?.status==='operation_review'?{review:r}:{msg:refused});};
    const create=async()=>{const r=state.review;setState({review:r,busy:'Saving…'});
        const a=await settle(()=>session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint}));
        if(!['transaction_committed','transaction_already_applied'].includes(a?.status)){setState({msg:'Not saved. Your current program is unchanged. Try again.'});return;}
        await onRefresh();toast?.('Rebuilt for '+fit.gym.label+'. The old one is still in your programs.');go('Plan');};
    const body=!plan?h(Note,null,'Choose a program first.'):!fit?h(Note,null,'Open Gyms and check your equipment list first. Then this compares your program with it.'):
        !fit.misfits.length?h(Note,{title:'Your program fits '+fit.gym.label},'Every exercise still ahead can be done with its equipment.'):h(Fragment,null,
            !state.review&&h(Note,{icon:'warn',title:fit.misfits.length+(fit.misfits.length===1?' exercise doesn’t fit':' exercises don’t fit')},fit.misfits.map(id=>exerciseName(screen,id)).join(', ')+'.'),
            state.review?(()=>{const p=state.review.proposal.plan,ids=[...new Set(p.weeks[0].sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId)))];
                return h('div',{'data-gym-fit-review':'',style:{display:'grid',gap:12}},
                    h(Note,{title:'Ready: '+p.weeks.length+' weeks, '+p.weeks[0].sessions.length+' days a week'},'Week 1 has '+ids.length+' exercises, and '+fit.gym.label+' can do every one.'),
                    h(Grp,{label:'Week 1'},p.weeks[0].sessions.map((d,i)=>h(Li,{key:d.dayId,title:'Day '+(i+1),sub:d.exercises.map(e=>exerciseName(screen,e.exerciseId)).join(', ')}))),
                    actions(h(Button,{kind:'filled',disabled:!!state.busy,'data-gym-fit-create':'',onClick:()=>void create()},state.busy??'Use this program'),
                        h(Button,{kind:'out',disabled:!!state.busy,onClick:()=>setState({})},'Not now')));})():
            h(Fragment,null,
                q&&h('p',{style:{margin:'0 4px',fontSize:14,lineHeight:1.45,color:'var(--osv)'}},
                    'Rebuilding keeps your goal, split, days and session length. It starts at week 1 of your current block, and your logged history still sets your weights. The old program stays in your programs.'+
                    (dropped.length?' '+listed(screen,dropped)+' can’t be a main lift here.':'')+
                    (plan.calendar?.mode==='strict'?' Fixed training dates need to be set again.':'')+
                    (plan.continuous?' Coach permissions go back to their defaults.':'')),
                state.msg&&h(Note,{tone:'ec'},state.msg),
                !q&&h(Note,null,'This kind of program can’t be rebuilt automatically. Replace these exercises in the program editor, or build a new program.'),
                busyNow(screen)?h(Note,null,'Finish your workout first.'):actions(
                    q&&!state.msg?.startsWith('This program')&&h(Button,{kind:'filled',disabled:!!state.busy,'data-gym-fit-build':'',onClick:()=>void review()},state.busy??'Rebuild for '+fit.gym.label),
                    h(Button,{kind:'out',disabled:!!state.busy,onClick:()=>go('Builder')},'Build a new program'))));
    return h('div',{className:'nx-screen'},h(DetailBar,{title:'Fit to your gym',sub:fit?.gym.label,onBack}),h(Scroll,null,body));
}
