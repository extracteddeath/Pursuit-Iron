// Auto Coach settings — board CoachManage (+ Tablet). Continuous plans only.
// Engine contract (plan.continuous): preset auto_coach | guided (paused) and six
// permissions for what a drafted block may change (volume, deload, exercises,
// phase, split, frequency). Each change is reviewPlanSettings({kind:'coaching'})
// → acceptPlanSettings; Undo is undoPlanSettings (latest change only). Auto
// Coach drafts at block ends and never applies changes without approval.
// The approval history list needs an engine read (ENGINE-HANDOFF 28).
import {Adapter} from '../board.js';

const PERMS=[['volume','Sets per muscle','Add or remove weekly sets where your results show it'],['deload','Deloads','Plan a lighter week when fatigue builds'],
    ['exercises','Exercise swaps','Replace a lift that has stalled; favourites stay'],['phase','Phase','Move between building, strength and peaking'],
    ['split','Split','Change how muscles are spread across days'],['frequency','Training days','Change how many days a week you train']];
const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const sw=on=>({on:on?'true':'false',track:on?'var(--p)':'var(--schh)',bord:on?'none':'inset 0 0 0 2px var(--ol)',thumb:on?'var(--op)':'var(--ol)',size:on?'24px':'16px',x:on?'24px':'8px'});

export class CoachManageAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={pending:null,undo:null,toast:''};}
    async apply(key,preset,permissions,label){
        const st=this.state;
        if(st.pending?.key===key){
            const r=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:st.pending.review.approvalFingerprint}));
            const ok=!/unresolved|refus/.test(r?.status??'');
            this.setState({pending:null,undo:ok?label:null,toast:ok?label+' · saved':'Not saved · '+words(r?.reason)});return;
        }
        const r=await this.run(()=>this.session.reviewPlanSettings({workspaceRevision:this.screen.workspaceRevision,kind:'coaching',preset,permissions}),{refresh:false});
        if(r?.status!=='operation_review'){this.setState({pending:null,toast:'Can’t change this · '+words(r?.reason)});return;}
        this.setState({pending:{key,review:r},toast:label+'? Tap again to confirm.'});
    }
    async undoLast(){
        const r=await this.run(()=>this.session.undoPlanSettings({workspaceRevision:this.screen.workspaceRevision,accepted:true}));
        this.setState({undo:null,toast:/undone/.test(r?.status??'')?'Undone':'Can’t undo · '+words(r?.reason)});
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),plan=this.screen.view?.plan,c=plan?.continuous;
        if(!c)return {pT:'Auto Coach is off',pD:'This program is fixed. Turn on Auto Coach from Coaching mode.',pBtn:'Open',pBg:'var(--sch)',pFg:'var(--os)',flipPause:()=>this.ctx.go('CoachModes'),
            cadTxt:'',perms:[],reads:[],hist:[],toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})};
        const paused=c.preset!=='auto_coach',P=c.permissions;
        const weeks=plan.weeks,cur=weeks.find(w=>w.id===this.screen.view.nextSession?.weekId)??weeks.at(-1),left=weeks.filter(w=>w.blockId===cur.blockId&&w.status!=='completed').length;
        const pend=k=>S.pending?.key===k;
        return {
            pT:paused?'Auto Coach is paused':'Auto Coach is on',
            pD:paused?'Your plan runs as written. Nothing is drafted until you resume.':(left?'Next check-in when this block ends ('+left+' week'+(left===1?'':'s')+' left).':'Next check-in: now. Review the next block.'),
            pBtn:pend('pause')?'Confirm':paused?'Resume':'Pause',pBg:paused?'var(--sch)':'var(--pc)',pFg:paused?'var(--os)':'var(--opc)',
            flipPause:()=>void this.apply('pause',paused?'auto_coach':'guided',P,paused?'Resume Auto Coach':'Pause Auto Coach'),
            cadTxt:'At the end of each block Auto Coach looks at what you logged and drafts the next block for your approval.',
            perms:PERMS.map(([k,t,d])=>({t:pend('p:'+k)?'Tap again: '+(P[k]?'stop allowing ':'allow ')+t.toLowerCase():t,d,sw:sw(P[k]),
                flip:()=>void this.apply('p:'+k,c.preset,{...P,[k]:!P[k]},(P[k]?'Stop: ':'Allow: ')+t)})),
            reads:['Logged sets, reps and effort (RIR)','Finish-page muscle feedback','Injury reports'].map(t=>({t})),
            hist:S.undo?[{k:'↺',t:S.undo,d:'Just now · you can undo your latest change',bg:'var(--pc)',fg:'var(--opc)',canUndo:true,ul:'Undo',undo:()=>void this.undoLast()}]:
                [{k:'i',t:'Approvals and drafts',d:'The full decision history isn’t available in this version yet.',bg:'var(--sch)',fg:'var(--os)',canUndo:false,ul:'',undo:()=>{}}],
            toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})
        };
    }
}
