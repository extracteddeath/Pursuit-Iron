// Injury journal — board Injuries (+ InjuriesTablet). readInjuryDashboard
// (reports, active); changes are reviewed and accepted: reviewInjuryChange
// ({action:'report'|'resolve', report, injuryId, previousEventId}) →
// acceptInjuryChange. Reopen = a new report on the same injury after its
// resolve event, keeping the last protection.
import {plainReason} from '../models/plain-reason.mjs';
import {Adapter} from '../board.js';

const REG={shoulder:'Shoulder',elbow:'Elbow',wrist:'Wrist',hip:'Hip',knee:'Knee',ankle:'Ankle',neck:'Neck',upper_back:'Upper back',lower_back:'Lower back',chest:'Chest',core:'Core'};
const IMPACT={monitor:'Monitor only',reduce:'Lighter loads on affected lifts',skip:'Skip affected lifts'};
const LEVEL={twinge:'Twinge',sore:'Sore',sharp:'Sharp'};
const SIDE={left:'Left ',right:'Right ',both:'Both ',unspecified:''};
const when=t=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric'});

export class InjuriesAdapter extends Adapter{
    constructor(ctx){super(ctx);this.d=null;}
    mount(){void this.load();}
    async load(){const r=await this.fetch(rev=>this.session.readInjuryDashboard({workspaceRevision:rev}));this.d=r?.status==='injury_dashboard_ready'?r:null;this.err=this.d?null:r?.reason;this.forceUpdate();}
    async change(action,injuryId,previousEventId,report){
        const rv=await this.run(()=>this.session.reviewInjuryChange({workspaceRevision:this.screen.workspaceRevision,action,report:report??null,injuryId,previousEventId}),{refresh:false});
        if(!rv?.approvalFingerprint&&!rv?.fingerprint){this.setState({deadMsg:'Not changed · '+plainReason(rv?.reason??rv?.status??'')});return;}
        const r=await this.run(()=>this.session.acceptInjuryChange({fingerprint:rv.approvalFingerprint??rv.fingerprint,accepted:true}));
        if(/unresolved|refus/.test(r?.status??''))this.setState({deadMsg:'Not changed · '+plainReason(r?.reason??'')});
        await this.load();
    }
    renderVals(){
        const d=this.d,st=this.state;
        const name=r=>(SIDE[r.side]??'')+(REG[r.region]??(r.part??'').replace(/_/g,' ')).toLowerCase();
        const title=r=>{const n=name(r);return n.charAt(0).toUpperCase()+n.slice(1);};
        const latest=new Map();for(const e of d?.history??d?.reports??[])latest.set(e.injuryId,e);
        const lastReport=new Map();for(const e of d?.history??d?.reports??[])if(e.action==='report')lastReport.set(e.injuryId,e);
        const active=(d?.active??[]).map(e=>({t:title(e.report),when:'Since '+when(e.report.onset?Date.parse(e.report.onset+'T12:00:00Z'):e.at),
            d:[LEVEL[e.report.level],e.report.note].filter(Boolean).join(' · ')||'Reported',prot:[IMPACT[e.report.impact]],
            resolve:()=>void this.change('resolve',e.injuryId,e.id,null),open:()=>this.ctx.go('InjuryDetail',{injuryId:e.injuryId})}));
        // Resolved injuries with their last report (readInjuryDashboard.injuryHistory); reopen is a reviewed report.
        const resolved=(d?.injuryHistory??[]).filter(h=>h.state==='resolved').map(h=>{const at=h.history.find(e=>e.id===h.latestEventId)?.at;
            return {t:title(h.lastReport),d:'Feels fine since '+(at?when(at):'—'),reopen:()=>void this.change('report',h.injuryId,h.latestEventId,h.lastReport)};});
        return {noneActive:active.length===0,active,resolved,
            deadOn:!!st.deadMsg,deadMsg:st.deadMsg??'',deadHide:()=>this.setState({deadMsg:''}),
            dead0:()=>this.ctx.go('InjuryDetail')};
    }
}
