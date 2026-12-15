// Coach — board Coach (+ CoachTablet). Mode from screen.view.mode and the
// plan's continuous settings; the phase strip from plan weeks; "Planned vs
// observed" from readHistory against the plan's prescriptions; the next
// decision is reviewNextBlock (continuous plans, after the block's last
// week). Review opens the proposal (board CoachProposal) with that review.
import {Adapter} from '../board.js';
import {phaseTitle,exerciseName} from '../models/today.mjs';

const on=b=>b?'true':'false';
const PERMS=[['volume','Volume','Add or trim sets from repeated comparable exposures'],['deload','Deload and recovery','Only after broad repeated hard misses'],
    ['exercises','Exercises','Swap lifts that stall or bother you'],['phase','Phase','Advance or repeat a phase from your evidence'],
    ['split','Split','Change how days are organised'],['frequency','Frequency','Change training days per week']];

// Saved next-round preferences (native futureBlockIntent.proposed or a migrated
// queue), in words. They never apply until the next block is reviewed.
const QF={days:v=>v+' days a week',count:v=>v+' days a week',minutes:v=>v+'-minute sessions',maxVisits:v=>'at most '+v+' exercises a session',barbellCap:v=>'at most '+v+' barbell lifts a session',allowSupersets:v=>v?'supersets allowed':'no supersets',
    allowBodyweight:v=>v?'bodyweight allowed':'no bodyweight',equipment:v=>v.length+' equipment types',split:v=>'split '+String(v).replace(/_/g,' '),
    excludedExerciseIds:(v,s)=>'no '+v.map(id=>exerciseName(s,id)).join(', '),musclePriorities:v=>Object.entries(v).filter(([,x])=>x==='high').map(([k])=>k+' priority').join(', ')||'priorities changed'};
function queuedText(q,s){if(!q||typeof q!=='object')return 'Preferences saved';
    return Object.entries(q).map(([k,v])=>QF[k]?QF[k](v,s):k.replace(/([A-Z])/g,' $1').toLowerCase()).filter(Boolean).join(' · ')||'Preferences saved';}
export class CoachAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={snoozed:false};this.hist=null;}
    mount(){void this.load();}
    async load(){const h=await this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:50}));this.hist=h?.status==='training_history_ready'?h:null;
        // Read-only: preferences queued for the next round in a migrated plan.
        const q=this.session.readMigratedQueuedPreferences?await this.fetch(rev=>this.session.readMigratedQueuedPreferences({workspaceRevision:rev})):null;
        this.queued=q?.status==='queued_preferences_ready'?q.pending:null;this.forceUpdate();}
    renderVals(){
        const st=this.state,s=this.screen,v=s.view;
        if(s?.status!=='training_screen_ready')return {coachOver:'No program',coachWeek:'',phases:[],phaseCols:'1fr',changes:[],evidence:[],perms:[],nextTitle:'Choose a program first',nextText:'',nextOver:'',reviewLbl:'Open programs',review:()=>this.ctx.go('ProgramLibrary')};
        const plan=v.plan,mode=v.mode?.mode,auto=!!plan.continuous&&plan.continuous.preset==='auto_coach';
        const lib=s.library?.find(p=>p.id===s.selectedPlanId);
        const curWeek=plan.weeks.find(w=>w.id===v.nextSession?.weekId)??plan.weeks.at(-1);
        const block=plan.weeks.filter(w=>w.blockId===curWeek?.blockId);
        const blocks=[...new Set(plan.weeks.map(w=>w.blockId))];
        // Phase strip: consecutive weeks with the same phase across the plan.
        const segs=[];for(const w of plan.weeks){const last=segs.at(-1);if(last&&last.phase===w.phase)last.n++;else segs.push({phase:w.phase,n:1,start:w.absoluteWeek});}
        const cur=curWeek?.absoluteWeek??0;
        const phases=segs.map(g=>{const done=g.start+g.n-1<cur,now=cur>=g.start&&cur<g.start+g.n;
            return {t:phaseTitle(g.phase),bg:done||now?'var(--p)':'var(--schh)',bd:done||now?'none':'inset 0 0 0 1.5px var(--ov)',fg:now?'var(--p)':'var(--osv)',w:now?800:600};});
        // Planned vs observed for the current block from finished workouts.
        const blockWeekIds=new Set(block.map(w=>w.id));
        const fin=(this.hist?.workouts??[]).filter(w=>blockWeekIds.has(w.weekId));
        const planned=block.filter(w=>w.status!=='planned'||fin.some(f=>f.weekId===w.id)).reduce((t,w)=>t+w.sessions.reduce((n,x)=>n+x.exercises.reduce((m,e)=>m+e.sets,0),0),0);
        let done=0,rirDiff=0,rirN=0;
        for(const w of fin)for(const r of w.rows)if(r.kind==='working'&&r.status==='performed'){done++;if(Number.isInteger(r.actual?.rir)&&Number.isInteger(r.target?.rir)){rirDiff+=r.actual.rir-r.target.rir;rirN++;}}
        const prs=fin.reduce((t,w)=>t+(w.recapEvidence?.records?.groups?.length??0),0);
        const allDone=plan.weeks.every(w=>w.status==='completed');
        const remaining=plan.weeks.filter(w=>w.blockId===curWeek?.blockId&&w.status!=='completed').reduce((t,w)=>t+w.sessions.length,0)-
            (v.plan.calendar?.entries??[]).filter(e=>blockWeekIds.has(e.weekId)&&e.status==='completed'&&plan.weeks.find(w=>w.id===e.weekId)?.status!=='completed').length;
        const review=async()=>{
            if(!plan.continuous){this.ctx.go('CoachModes');return;}
            // Standing consent (CoachManage): at a completed block the athlete's tap is the
            // explicit boundary command; small accessory reductions apply without a draft.
            if(allDone&&plan.continuous.minorAutoEnabled===true){
                const before=plan;
                const a=await this.run(()=>this.session.applyAutomaticMinorCoachBoundary({workspaceRevision:this.screen.workspaceRevision}));
                if(['transaction_committed','transaction_already_applied'].includes(a?.status)){
                    const src=before.weeks.find(w=>w.id===a.receipt?.decision?.automaticMinorAdjustment?.sourceWeekId);
                    const after=this.screen.view?.plan,nb=after?.weeks?.find(w=>w.blockId===a.receipt?.decision?.automaticMinorAdjustment?.blockId);
                    const sets=w=>new Map(w.sessions.flatMap(x=>x.exercises.map(e=>[x.dayId+':'+e.exerciseId,e.sets])));
                    let rows=0,cut=0;if(src&&nb){const A=sets(src),B=sets(nb);for(const [k,n] of A){const m=B.get(k);if(m!=null&&m<n){rows++;cut+=n-m;}}}
                    this.setState({deadMsg:'Next block started with the small reductions you allowed'+(rows?': '+rows+' accessory '+(rows===1?'row':'rows')+' −1 set ('+cut+' sets a week)':'')+'. Undo in Coach settings › Decision history.'});
                    return;
                }
                if(!/NO_|NOT_ELIGIBLE|REQUIRED|REFUSED|UNCHANGED/.test(a?.reason??'')&&a?.reason)this.setState({deadMsg:'Automatic step skipped · '+String(a.reason).toLowerCase().replace(/_/g,' ')});
            }
            const r=await this.run(()=>this.session.reviewNextBlock({workspaceRevision:this.screen.workspaceRevision}),{refresh:false});
            if(r?.status==='renewal_review_ready'||r?.status==='operation_review')this.ctx.go('CoachProposal',{review:r});
            else this.setState({deadMsg:'Not ready yet · '+String(r?.reason??'').toLowerCase().replace(/_/g,' ')});
        };
        const perms=plan.continuous?.permissions??null;
        const pickMode=m=>{if((m==='auto')!==auto)this.ctx.go('CoachModes',{want:m});};
        return {
            gC:on(!auto),aC:on(auto),gBg:auto?'transparent':'var(--s)',gFg:auto?'var(--osv)':'var(--os)',aBg:auto?'var(--p)':'transparent',aFg:auto?'var(--op)':'var(--osv)',
            pickGuided:()=>pickMode('guided'),pickAuto:()=>pickMode('auto'),
            coachOver:(lib?.name??'Program')+' · Block '+(blocks.indexOf(curWeek?.blockId)+1),coachWeek:curWeek?'Week '+curWeek.weekInBlock+' of '+block.length:'',
            phases,phaseCols:segs.map(g=>g.n+'fr').join(' '),
            nextOver:plan.continuous?(allDone?'Next decision · now':'Next decision · after this block'):'Fixed '+(mode==='fixed_block'?'block':'cycle'),
            nextTitle:plan.continuous?(allDone?'Next block is ready to draft':remaining+' session'+(remaining===1?'':'s')+' left in this block'):'Auto Coach is off',
            nextText:plan.continuous?(allDone?(plan.continuous.minorAutoEnabled?'Small accessory reductions you allowed apply when you continue; anything bigger is drafted for your approval.':'Auto Coach drafts it from your completed workouts. Nothing changes until you approve.'):'When the block ends, Auto Coach drafts the next one from what you logged. You review every change first.')
                :'This program runs as written. Turn on Auto Coach to have each block drafted from your results; you approve every change.',
            changes:[],snoozed:st.snoozed,snoozeTxt:'Reminder set. The next block waits for your review.',
            reviewLbl:plan.continuous?(allDone?(plan.continuous.minorAutoEnabled?'Continue':'Review changes'):'Preview next block'):'Coaching options',review:()=>void review(),
            laterP:on(st.snoozed),laterLbl:st.snoozed?'Reminded':'Later',later:()=>this.setState({snoozed:!st.snoozed}),
            evidence:[{v:done+' / '+planned,l:'working sets done'},{v:rirN?(rirDiff/rirN>=0?'+':'')+(rirDiff/rirN).toFixed(1):'—',l:'avg RIR vs target'},
                {v:String(prs),l:'PRs this block'},{v:'—',l:'broad hard misses'}],
            perms:PERMS.map(([k,t,d],i)=>{const p=perms?!!perms[k]:false;return {t,d,on:on(p),line:'0',rad:i===0?'24px 24px 8px 8px':(i===PERMS.length-1?'8px 8px 24px 24px':'8px'),
                track:p?'var(--p)':'var(--schh)',bord:p?'none':'inset 0 0 0 2px var(--ol)',thumb:p?'var(--op)':'var(--ol)',size:p?'24px':'16px',x:p?'24px':'8px',
                flip:()=>this.ctx.go('CoachPermissions')};}),
            queuedOn:!!(plan.futureBlockIntent?.proposed||this.queued),
            queuedTxt:queuedText(plan.futureBlockIntent?.proposed??this.queued?.queued,s)+' · applies only after you review the next block',
            deadOn:!!st.deadMsg,deadMsg:st.deadMsg??'',deadHide:()=>this.setState({deadMsg:''}),dead0:()=>this.ctx.go('CoachPermissions')
        };
    }
}
