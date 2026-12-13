// Programs — board ProgramLibrary (+ Tablet). Yours: screen.library (plans;
// Open = session.select(planId) then Plan) and freestyle routines
// (readFreestyleDashboard; Start → QuickStart with the routine). Templates:
// the builder's split families (the only ones the engine builds — see
// ENGINE-HANDOFF), each opening Builder preset. Code: reviewProgramShare →
// acceptPlanSettings, with the board's default import options.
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
    mount(){void this.fetch(rev=>this.session.readFreestyleDashboard({workspaceRevision:rev})).then(f=>{this.free=f?.status==='freestyle_routines_ready'?f:null;this.forceUpdate();});}
    async open(p){
        if(p.id!==this.screen.selectedPlanId){
            const r=await this.run(()=>this.session.select(p.id));
            if(r?.status!=='training_screen_ready'){this.setState({deadMsg:'Can’t switch now · '+String(r?.reason??'').toLowerCase().replace(/_/g,' ')});return;}
        }
        this.ctx.go('Plan');
    }
    async share(p){
        const r=await this.run(()=>this.session.exportProgramShare({workspaceRevision:this.screen.workspaceRevision,kind:'cycle',title:p.name.slice(0,100)}),{refresh:false});
        const code=['program_share_ready','program_cycle_share_ready'].includes(r?.status)?r.code:null;
        if(!code){this.setState({deadMsg:'No code · '+String(r?.reason??r?.status??'').toLowerCase().replace(/_/g,' ')});return;}
        try{await navigator.clipboard?.writeText(code);}catch{}
        this.setState({deadMsg:'Share code copied · paste it to whoever you’re sharing with'});
    }
    async duplicate(){
        const rv=await this.run(()=>this.session.reviewReconstruction({workspaceRevision:this.screen.workspaceRevision,operation:'duplicate',calendar:{mode:'flexible'}}),{refresh:false});
        if(rv?.status!=='operation_review'){this.setState({deadMsg:'Can’t duplicate · '+String(rv?.reason??rv?.status??'').toLowerCase().replace(/_/g,' ')});return;}
        const r=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:rv.approvalFingerprint}));
        this.setState({deadMsg:/unresolved|refus/.test(r?.status??'')?'Not duplicated · '+String(r?.reason??'').toLowerCase().replace(/_/g,' '):'Duplicated · the copy is now active'});
    }
    async importCode(){
        const code=this.state.code.trim();
        const rv=await this.run(()=>this.session.reviewProgramShare({workspaceRevision:this.screen.workspaceRevision,code,repeatWeeks:1,equipment:'gym',allowBodyweight:true,
            allowSupersets:true,includeWarmups:true,maximumSessionSeconds:75*60,legacyMapping:null}),{refresh:false});
        if(rv?.status!=='operation_review'){this.setState({deadMsg:'Code not accepted · '+String(rv?.reason??rv?.status??'').toLowerCase().replace(/_/g,' ')});return;}
        const r=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:rv.approvalFingerprint}));
        if(/unresolved|refus/.test(r?.status??'')){this.setState({deadMsg:'Not imported · '+String(r?.reason??'').toLowerCase().replace(/_/g,' ')});return;}
        this.ctx.go('Plan');
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),s=this.screen;
        const seg=on=>({on:on?'true':'false',bg:on?'var(--s)':'transparent'});
        const chip=on=>({on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)'});
        const act=(t,go,href)=>({t,href:href??'',isLink:!!href,isBtn:!href,go});
        const plans=(s.library??[]).map(p=>{const on=p.id===s.selectedPlanId,done=p.completedWeeks>=p.weeks;
            return {n:p.name,tag:on?'ACTIVE':done?'FINISHED':'SAVED',d:[KIND[p.kind]??p.kind,publicSplitName(p.split)??'',p.weeks+' weeks',p.completedWeeks?p.completedWeeks+' done':''].filter(Boolean).join(' · '),
                bg:on?'var(--pc)':'var(--scl)',fg:on?'var(--opc)':'var(--os)',
                acts:[act(on?'Open':'Switch to',()=>void this.open(p)),...(on?[act('Share code',()=>void this.share(p)),act('Duplicate',()=>void this.duplicate())]:[])]};});
        const routines=(this.free?.routines??[]).map(r=>({n:r.name,tag:'ROUTINE',d:'Routine · '+(r.exercises?.length??r.slots?.length??0)+' lifts',bg:'var(--scl)',fg:'var(--os)',
            acts:[act('Start',()=>this.ctx.go('QuickStart',{routineId:r.id}))]}));
        const c=S.code;
        return {
            tabs:['Yours','Templates','Code'].map((t,i)=>({t,...seg(S.tab===i),pick:()=>set({tab:i})})),tMine:S.tab===0,tTpl:S.tab===1,tCode:S.tab===2,
            mine:[...plans,...routines],
            tf:['All','Named','Splits'].map(t=>({t,...chip(S.tf===t),pick:()=>set({tf:t})})),
            tpl:TPL.filter(t=>S.tf==='All'||t[4]===S.tf).map(t=>({n:t[1],d:t[2],days:t[3],go:()=>this.ctx.go('Builder',{split:t[0]})})),
            code:S.code,setCode:e=>set({code:e.target.value.trim()}),codeOk:c.length>=10,codeBad:c.length>0&&c.length<10&&S.code.length>=6,
            importCode:()=>void this.importCode(),
            toastOn:!!S.deadMsg,toast:S.deadMsg??'',hideToast:()=>set({deadMsg:''}),deadOn:!!S.deadMsg,deadMsg:S.deadMsg??'',deadHide:()=>set({deadMsg:''}),dead0:()=>this.ctx.go('Builder'),dead1:()=>void this.importCode(),dead2:()=>this.ctx.go('ImportProgram')
        };
    }
}
