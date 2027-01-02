// Programs — board ProgramLibrary (+ Tablet). Yours: screen.library (plans;
// Open = session.select(planId) then Plan) and freestyle routines
// (readFreestyleDashboard; Start → QuickStart with the routine). Templates:
// the builder's split families (the only ones the engine builds — see
// ENGINE-HANDOFF), each opening Builder preset. Code → ImportProgram
// (screens/share.js: options, reviewed preview, second-tap Add).
import {plainReason} from '../models/plain-reason.mjs';
import {Adapter} from '../board.js';
import {BUILDER_SPLITS} from '../../rewrite-engine/browser-builder-choices.mjs';
import {methodPolicyForSplit,publicSplitName} from '../../modules/next-engine/method-policy.js';

const KIND={cycle:'Cycle',block:'Block',continuous:'Auto Coach'};
// Templates are the engine's split families (BUILDER_SPLITS), named by
// publicSplitName; each opens the builder with that family preset.
const named=k=>methodPolicyForSplit(k).mode==='pursuit_interpretation';
const TPL=Object.entries(BUILDER_SPLITS).filter(([k])=>k!=='custom').map(([k,n])=>[k,publicSplitName(k),named(k)?'Named method · Pursuit interpretation':'Pursuit structure',
    n.length===1?n[0]+' d':n[0]+'–'+n[n.length-1]+' d',named(k)?'Named':'Splits']);

export class ProgramLibraryAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={tab:Number(ctx.params?.tab)||0,tf:'All',code:''};this.free=null;}
    mount(){
        void this.fetch(rev=>this.session.readFreestyleDashboard({workspaceRevision:rev})).then(f=>{this.free=f?.status==='freestyle_routines_ready'?f:null;this.forceUpdate();});}
    async open(p){
        if(p.id!==this.screen.selectedPlanId){
            const r=await this.run(()=>this.session.select(p.id));
            if(r?.status!=='training_screen_ready'){this.setState({deadMsg:'Can’t switch now · '+plainReason(r?.reason??'')});return;}
        }
        this.ctx.go('Plan');
    }
    share(){this.ctx.go('ImportProgram',{mode:'share'});}
    async duplicate(){
        const rv=await this.run(()=>this.session.reviewReconstruction({workspaceRevision:this.screen.workspaceRevision,operation:'duplicate',calendar:{mode:'flexible'}}),{refresh:false});
        if(rv?.status!=='operation_review'){this.setState({deadMsg:'Can’t duplicate · '+plainReason(rv?.reason??rv?.status??'')});return;}
        const r=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:rv.approvalFingerprint}));
        this.setState({deadMsg:/unresolved|refus/.test(r?.status??'')?'Not duplicated · '+plainReason(r?.reason??''):'Duplicated · the copy is now active'});
    }
    importCode(){this.ctx.go('ImportProgram',{code:this.state.code.trim()});}
    renderVals(){
        const S=this.state,set=o=>this.setState(o),s=this.screen;
        const seg=on=>({on:on?'true':'false',bg:on?'var(--s)':'transparent'});
        const chip=on=>({on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)'});
        const act=(t,go,href)=>({t,href:href??'',isLink:!!href,isBtn:!href,go});
        const manage=act('Manage',()=>this.ctx.go('Plan',{programs:'1'}));
        const plans=(s.library??[]).map(p=>{const on=p.id===s.selectedPlanId,done=p.completedWeeks>=p.weeks;
            return {n:p.name,tag:on?'ACTIVE':done?'FINISHED':'SAVED',d:[KIND[p.kind]??p.kind,publicSplitName(p.split)??'',p.weeks+' weeks',p.completedWeeks?p.completedWeeks+' done':''].filter(Boolean).join(' · '),
                bg:on?'var(--pc)':'var(--scl)',fg:on?'var(--opc)':'var(--os)',
                acts:[act(on?'Open':'Switch to',()=>void this.open(p)),...(on?[...(s.view?.plan?.constructionRecipe?[]:[act('Change anything',()=>this.ctx.go('HandProgram',{edit:'1'}))]),act('Share code',()=>this.share()),act('Duplicate',()=>void this.duplicate())]:[]),manage]};});
        const routines=(this.free?.routines??[]).map(r=>({n:r.name,tag:'ROUTINE',d:'Routine · '+(r.exercises?.length??r.slots?.length??0)+' lifts',bg:'var(--scl)',fg:'var(--os)',
            acts:[act('Start',()=>this.ctx.go('QuickStart',{routineId:r.id}))]}));
        if(s.sekuFit)plans.unshift({n:'SekuFit Advanced',tag:s.sekuFit.week>18?'FINISHED':'SAVED',
            d:s.sekuFit.week>18?'18 weeks complete':'Week '+s.sekuFit.week+' · Day '+(s.sekuFit.day+1),
            bg:'var(--pc)',fg:'var(--opc)',acts:[act(s.sekuFit.active?'Resume':'Open',()=>this.ctx.go('SekuFit')),act('Peak loads',()=>this.ctx.go('SekuFit',{tab:'peak'}))]});
        const c=S.code;
        return {
            tabs:['Yours','Templates','Code'].map((t,i)=>({t,...seg(S.tab===i),pick:()=>set({tab:i})})),tMine:S.tab===0,tTpl:S.tab===1,tCode:S.tab===2,
            mine:[...plans,...routines],
            tf:['All','Named','Splits'].map(t=>({t,...chip(S.tf===t),pick:()=>set({tf:t})})),
            tpl:[...(S.tf==='Splits'?[]:[{n:'SekuFit Advanced',d:'18 weeks · Hypertrophy, strength and peak',days:'5 d',href:s.sekuFit?'SekuFit.dc.html?tab=peak':'SekuFit.dc.html'}]),...TPL.filter(t=>S.tf==='All'||t[4]===S.tf).map(t=>({n:t[1],d:t[2],days:t[3],href:'Builder.dc.html?split='+t[0]}))],
            code:S.code,setCode:e=>set({code:e.target.value.trim()}),codeOk:c.length>=4,codeBad:c.length>0&&c.length<10&&S.code.length>=6,
            importCode:()=>this.importCode(),
            toastOn:!!S.deadMsg,toast:S.deadMsg??'',hideToast:()=>set({deadMsg:''}),deadOn:!!S.deadMsg,deadMsg:S.deadMsg??'',deadHide:()=>set({deadMsg:''}),dead0:()=>this.ctx.go('Builder'),dead1:()=>this.importCode(),dead2:()=>this.ctx.go('ImportProgram')
        };
    }
}
