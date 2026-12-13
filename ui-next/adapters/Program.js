// Program editor — board Program (+ Tablet), opened from Plan "Edit program".
// Reads the saved plan (screen.view.plan) and edits one unissued week of the
// current block. Edits are staged here, then each one goes through its own
// engine review and explicit Apply:
//   sets / reps / RIR / method → reviewPlanSettings('edit_program_prescription')
//   rest                       → reviewPlanSettings('edit_program_rest')
//   order (one step)           → reviewPlanSettings('reorder_exercises')
//   then acceptPlanSettings({accepted, fingerprint}).
// What is editable comes from the engine's own bounds
// (manualProgramPrescriptionBounds, personalExerciseOrderEditable); main
// lifts, percentage, top-set and other protected rows stay locked.
import {Adapter} from '../board.js';
import {manualProgramPrescriptionBounds,personalExerciseOrderEditable,personalAuthoredRestEditable} from '../../rewrite-engine/prescription-policy.mjs';
import {planCustomCatalog} from '../../rewrite-engine/custom-exercise-catalog.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {publicSplitName} from '../../modules/next-engine/method-policy.js';
import {exerciseName,sessionTitle,METHODS} from '../models/today.mjs';

const fmt=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const WHY={PROGRAM_PRESCRIPTION_OUTSIDE_REVIEWED_POLICY:'outside what this lift allows this week',PROGRAM_REST_SLOT_PROTECTED:'rest is fixed for this lift now',
    ACTIVE_WORKOUT_LOCK:'finish your workout first'};
const why=r=>WHY[r]??words(r);
const LABEL={chest:'Chest',back:'Back',side_delts:'Side delts',rear_delts:'Rear delts',front_delts:'Front delts',biceps:'Biceps',triceps:'Triceps',quads:'Quads',
    hamstrings:'Hamstrings',glutes:'Glutes',calves:'Calves',core:'Abs',traps:'Traps',forearms:'Forearms',adductors:'Adductors',abductors:'Abductors',neck:'Neck',lower_back:'Lower back'};
// Same gate as the classic view's ProgramRestEditor (non-continuous scope).
// Asked in #1336 to export one shared predicate so both views stop copying it.
const restOk=(w,s,e,cat)=>{
    const p=e.prescription;
    return !(!['hypertrophy_isolation','hypertrophy_compound'].includes(p.role)||p.policyVersion!=='reference-prescription-v1'||
        ((e.userOwned||w.protectedSlotIds?.includes(e.slotId))&&!personalAuthoredRestEditable(w,s,e,cat))||e.protected||p.owner==='manual'||
        p.progressionSelection?.source==='manual'||Object.values(p.ownership??{}).includes('user')||p.advancedTechnique||p.strengthScheme||p.straightCurve||
        p.percentageProtocol||p.legacyPercentageReference||p.legacyAdvancedProgression||p.legacyEffortProfile||s.executionGroups?.some(g=>g.optionIds.includes(e.slotId)));
};

export class ProgramAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={week:null,day:0,open:-1,cmp:false,staged:[],step:null,msg:''};}
    get plan(){return this.screen.view?.plan;}
    weeks(){const p=this.plan;if(!p)return [];const first=p.weeks.find(w=>w.status==='planned');return first?p.weeks.filter(w=>w.blockId===first.blockId&&w.status==='planned').slice(0,4):[];}
    week(){const ws=this.weeks();return ws.find(w=>w.id===this.state.week)??ws[0]??null;}
    catalog(){return planCustomCatalog(this.plan,EXERCISES)??EXERCISES;}
    // The staged value for a slot, merged over the saved prescription.
    cur(e){
        const p=e.prescription,d=this.state.staged.filter(x=>x.slotId===e.slotId&&x.weekId===this.week().id).reduce((o,x)=>({...o,...x.values}),{});
        return {sets:d.sets??e.sets,lo:d.lo??p.reps[0],hi:d.hi??p.reps[1],rir:d.rir??p.rir,rest:d.rest??p.restSeconds,method:d.method??p.progressionMethod,edited:Object.keys(d).length>0};
    }
    stage(e,s,values,kind){
        const w=this.week();
        this.setState(st=>({staged:[...st.staged,{kind,weekId:w.id,dayId:s.dayId,slotId:e.slotId,name:exerciseName(this.screen,e.exerciseId),values}],step:null,msg:''}));
    }
    // Collapse staged edits into engine requests: one prescription change and
    // one rest change per slot (latest values), reorders in order.
    requests(){
        const out=[],seen=new Map();
        for(const x of this.state.staged){
            if(x.kind==='order'){out.push({kind:'reorder_exercises',exerciseOrder:{weekId:x.weekId,dayId:x.dayId,slotId:x.slotId,direction:x.values.direction},label:x.name+' moved '+(x.values.direction<0?'earlier':'later')});continue;}
            const k=x.kind+'|'+x.weekId+'|'+x.slotId;
            if(!seen.has(k)){seen.set(k,{...x,values:{}});out.push(seen.get(k));}
            Object.assign(seen.get(k).values,x.values);
        }
        const w=this.plan?.weeks??[];
        return out.map(x=>{
            if(x.kind==='reorder_exercises')return x;
            const e=w.find(q=>q.id===x.weekId)?.sessions.find(s=>s.dayId===x.dayId)?.exercises.find(e=>e.slotId===x.slotId);
            if(!e)return null;
            const p=e.prescription,v=x.values;
            if(x.kind==='rest')return {kind:'edit_program_rest',restEdit:{weekId:x.weekId,dayId:x.dayId,slotId:x.slotId,restSeconds:v.rest},label:x.name+' rest '+fmt(p.restSeconds)+' → '+fmt(v.rest)};
            const sets=v.sets??e.sets,reps=[v.lo??p.reps[0],v.hi??p.reps[1]],rir=v.rir??p.rir,method=v.method;
            return {kind:'edit_program_prescription',prescriptionEdit:{weekId:x.weekId,dayId:x.dayId,slotId:x.slotId,sets,reps,rir,...(method&&method!==p.progressionMethod?{method}:{})},
                label:x.name+' '+e.sets+'×'+p.reps.join('–')+' RIR '+p.rir+' → '+sets+'×'+reps.join('–')+' RIR '+rir+(method&&method!==p.progressionMethod?' · '+(METHODS[method]??method):'')};
        }).filter(Boolean).sort((a,b)=>(a.kind==='edit_program_prescription')-(b.kind==='edit_program_prescription'));
    }
    async reviewNext(){
        const q=this.requests()[0];if(!q)return;
        const {label,...req}=q;
        const r=await this.run(()=>this.session.reviewPlanSettings({workspaceRevision:this.screen.workspaceRevision,...req}),{refresh:false});
        // A refused change is dropped (the engine owns what is editable).
        if(r?.status!=='operation_review'){this.setState({staged:this.without(q),msg:label+' · not applied · '+why(r?.reason??r?.status),step:null});return;}
        this.setState({step:{review:r,label}});
    }
    async apply(){
        const st=this.state.step;if(!st)return;
        const r=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:st.review.approvalFingerprint}));
        if(/unresolved|refus/.test(r?.status??'')){this.setState({msg:'Not applied · '+why(r?.reason),step:null});return;}
        this.setState({staged:this.without(this.requests()[0]),step:null,msg:'Applied · '+st.label});
    }
    // Staged edits minus those one request covers.
    without(done){
        const key=done.prescriptionEdit??done.restEdit??done.exerciseOrder,kind={edit_program_prescription:'rx',edit_program_rest:'rest',reorder_exercises:'order'}[done.kind];
        let dropped=false;
        return this.state.staged.filter(x=>{
            if(x.slotId!==key.slotId||x.weekId!==key.weekId||x.kind!==kind)return true;
            if(kind==='order'){if(dropped)return true;dropped=true;}
            return false;
        });
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),plan=this.plan,w=this.week();
        const chip=on=>({on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)'});
        const seg=on=>({on:on?'true':'false',bg:on?'var(--s)':'transparent'});
        if(!plan||!w)return {title:plan?.preferences?.name??'Program',sub:'No unissued week left to edit in this block',blocks:[],cmp:false,cmpOn:'false',cmpRows:[],toggleCmp:()=>{},days:[],daySum:'',lifts:[],
            undo:()=>{},undoFg:'var(--ol)',save:()=>{},saveLbl:'Nothing to edit',saveBg:'var(--sch)',saveFg:'var(--ol)',cmpBg:'transparent',cmpFg:'var(--p)',colA:'',colB:'',cmpNote:''};
        const sessions=w.sessions,s=sessions[Math.min(S.day,sessions.length-1)],cat=this.catalog();
        const list=s.exercises;
        const est=list.reduce((a,e)=>{const c=this.cur(e);return a+c.sets*(c.rest+45);},0)/60;
        // Compare: this week's direct-set ledger against the previous week's.
        const prev=plan.weeks[plan.weeks.indexOf(w)-1];
        const led=x=>new Map((x?.audit?.ledgers??[]).filter(l=>l.id.startsWith('direct.')).map(l=>[l.id.slice(7),Math.round((Number(l.actual)||0)/1000)]));
        const a=led(prev),b=led(w);
        const cmpRows=[...b.keys()].filter(k=>(b.get(k)||a.get(k))).sort((x,y)=>b.get(y)-b.get(x)).slice(0,8)
            .map(k=>({m:LABEL[k]??k,a:prev?a.get(k)??0:'—',b:b.get(k),fg:prev&&b.get(k)>(a.get(k)??0)?'var(--p)':prev&&b.get(k)<(a.get(k)??0)?'var(--gold)':'var(--os)'}));
        const reqs=this.requests(),step=S.step;
        return {
            title:plan.preferences?.name??'Program',
            sub:'Program · '+publicSplitName(plan.preferences?.split)+' · '+(plan.preferences?.days??sessions.length)+' days',
            blocks:this.weeks().map(x=>({t:'Week '+x.absoluteWeek+(x===this.weeks()[0]?' · next':''),...chip(x.id===w.id),pick:()=>set({week:x.id,open:-1})})),
            cmp:S.cmp,cmpOn:S.cmp?'true':'false',cmpBg:S.cmp?'var(--p)':'transparent',cmpFg:S.cmp?'var(--op)':'var(--p)',toggleCmp:()=>set({cmp:!S.cmp}),cmpRows,
            colA:prev?'Week '+prev.absoluteWeek:'—',colB:'Week '+w.absoluteWeek,
            cmpNote:'Edits apply to unissued weeks only. Each change is reviewed before it applies.',
            days:sessions.map((x,i)=>({t:sessionTitle(x),...seg(x===s),pick:()=>set({day:i,open:-1})})),
            daySum:list.length+' exercises · '+list.reduce((t,e)=>t+this.cur(e).sets,0)+' sets · ~'+Math.round(est)+' min',
            lifts:list.map((e,i)=>{
                const c=this.cur(e),p=e.prescription,open=S.open===i;
                const bounds=manualProgramPrescriptionBounds(w,s,e,cat),orderOk=personalExerciseOrderEditable(w,s,e,cat),rest=restOk(w,s,e,cat);
                const lock=what=>()=>this.setState({msg:exerciseName(this.screen,e.exerciseId)+': '+what+' is set by the program for this lift'});
                const st=(l,key,d,[min,max],show,kind='rx')=>{
                    const ok=kind==='rest'?rest:!!bounds;
                    return {l,v:show?show(c[key]):c[key],
                        dn:ok?()=>{const v=Math.max(min,c[key]-d);if(v===c[key])return;const o={[key]:v};if(key==='hi'&&v<c.lo)return;this.stage(e,s,o,kind);}:lock(l.toLowerCase()),
                        upb:ok?()=>{const v=Math.min(max,c[key]+d);if(v===c[key])return;const o={[key]:v};if(key==='lo'&&v>c.hi)o.hi=v;this.stage(e,s,o,kind);}:lock(l.toLowerCase())};};
                return {n:exerciseName(this.screen,e.exerciseId),mine:c.edited||!!e.userOwned,open,exp:open?'true':'false',bg:open?'var(--sc)':'var(--scl)',
                    sum:c.sets+' × '+(c.lo===c.hi?c.lo:c.lo+'–'+c.hi)+' · RIR '+c.rir+' · rest '+fmt(c.rest)+' · '+(p.progressionSelection?.source==='manual'?'Pinned':'Auto')+' · '+(METHODS[c.method]??words(c.method)),
                    toggle:()=>set({open:open?-1:i}),
                    up:()=>{if(i===0)return;if(!orderOk)return lock('order')();this.stage(e,s,{direction:-1},'order');},
                    down:()=>{if(i===list.length-1)return;if(!orderOk)return lock('order')();this.stage(e,s,{direction:1},'order');},
                    upFg:i&&orderOk?'var(--os)':'var(--ol)',dnFg:i<list.length-1&&orderOk?'var(--os)':'var(--ol)',
                    steps:[st('Sets','sets',1,bounds?.sets??[1,1]),st('Reps low','lo',1,bounds?.reps??[1,1]),st('Reps high','hi',1,bounds?.reps??[1,1]),
                        st('RIR','rir',1,bounds?.rir??[0,0]),st('Rest','rest',15,[30,300],fmt,'rest')],
                    progs:(bounds?.methods??[p.progressionMethod]).map(m=>({t:METHODS[m]??words(m),...chip(c.method===m),pick:()=>bounds&&m!==c.method?this.stage(e,s,{method:m},'rx'):null})),
                    progNote:bounds?'Changes apply to week '+w.absoluteWeek+' only. The engine keeps progressing the load from what you log.':
                        e.reviewedPrescription||e.userOwned?'You\'ve already changed this lift for week '+w.absoluteWeek+'. Its other settings stay as reviewed.':
                        'This lift\'s prescription is owned by the program (main lift, percentage or specialised work), so it isn\'t edited here.',
                    reset:()=>this.setState(st=>({staged:st.staged.filter(x=>!(x.slotId===e.slotId&&x.weekId===w.id)),step:null}))};
            }),
            undo:()=>{if(!S.staged.length)return;this.setState(st=>({staged:st.staged.slice(0,-1),step:null}));},undoFg:S.staged.length?'var(--p)':'var(--ol)',
            save:()=>void(step?this.apply():this.reviewNext()),
            saveLbl:step?'Apply · '+step.label:reqs.length?(S.msg?S.msg+' · next: ':'')+'Review '+reqs.length+(reqs.length===1?' change':' changes'):S.msg||'No changes',
            saveBg:step?'var(--p)':reqs.length?'var(--p)':'var(--sch)',saveFg:step||reqs.length?'var(--op)':'var(--ol)',
            toastOn:!!S.msg,toast:S.msg,hideToast:()=>set({msg:''})
        };
    }
}
