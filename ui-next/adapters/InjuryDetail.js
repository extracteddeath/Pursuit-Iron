// Injury detail — board InjuryDetail (spec board), params {injuryId}.
// Engine model (injury-journal): an athlete-reported area, side, level
// (twinge / sore / sharp) and protection (monitor / reduce = fewer remaining
// sets on affected lifts / skip affected lifts), plus a note. Changes are
// reviewed events on the same injury: report (update or reopen), resolve,
// remove (only after resolve; a journal tombstone). Affected lifts are the
// current plan's exercises whose catalog parts overlap the area
// (compileInjuryCatalogProjection) — area matching, not a diagnosis.
// In-workout application stays in the logger (reviewInjuryWorkoutChange).
import {plainReason} from '../models/plain-reason.mjs';
import {Adapter} from '../board.js';
import {shownSessions} from '../../rewrite-engine/week-muscles.mjs';
import {screenOwnLiftCatalog} from '../../rewrite-engine/own-lifts.mjs';
import {exerciseName} from '../models/today.mjs';
import {INJURY_REGIONS} from '../../rewrite-engine/injury-journal.mjs';
import {compileInjuryCatalogProjection} from '../../rewrite-engine/injury-catalog.mjs';

const REG={shoulder:'Shoulder',elbow:'Elbow',wrist:'Wrist',hip:'Hip',knee:'Knee',ankle:'Ankle',neck:'Neck',upper_back:'Upper back',lower_back:'Lower back',chest:'Chest',core:'Core'};
const LEVEL={twinge:'Twinge',sore:'Sore',sharp:'Sharp'};
const IMPACT={monitor:['Watch only','Nothing changes; it stays in your journal'],reduce:['Fewer sets','Affected lifts drop their remaining sets (rounded up)'],skip:['Skip affected lifts','Affected lifts are skipped until it feels fine']};
const DEFAULT={twinge:'monitor',sore:'reduce',sharp:'skip'};
const SIDE={left:'Left',right:'Right',both:'Both sides',unspecified:''};
const words=plainReason;
const D=t=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric'});
const ACT={report:'Reported',resolve:'Feels fine',remove:'Removed'};
let PROJ=null;

export class InjuryDetailAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={ed:null,confirm:null,toast:''};this.d=null;}
    mount(){void this.load();}
    async load(){const r=await this.fetch(rev=>this.session.readInjuryDashboard({workspaceRevision:rev}));this.d=r?.status==='injury_dashboard_ready'?r:null;this.forceUpdate();}
    async change(action,report,label){
        const ev=this.events(),last=ev.at(-1),isNew=!this.ctx.params?.injuryId;
        const rv=await this.run(()=>this.session.reviewInjuryChange({workspaceRevision:this.screen.workspaceRevision,action,report:report??null,
            ...(isNew?{}:{injuryId:this.ctx.params.injuryId}),previousEventId:isNew?null:last?.id??null}),{refresh:false});
        if(!rv?.approvalFingerprint){this.setState({toast:'Not changed · '+words(rv?.reason),confirm:null});return false;}
        const r=await this.run(()=>this.session.acceptInjuryChange({fingerprint:rv.approvalFingerprint,accepted:true}));
        const ok=['injury_event_ready','injury_already_applied'].includes(r?.status);
        this.setState({toast:ok?label:'Not changed · '+words(r?.reason),confirm:null,...(ok?{ed:null}:{})});
        await this.load();
        if(ok&&action==='remove')this.ctx.go('Injuries');
        if(ok&&isNew)this.ctx.go('InjuryDetail',{injuryId:rv.proposal.request.event.injuryId});
        return ok;
    }
    // injuryHistory (12c540b1): validated per-injury lineage with the last report body.
    events(){const id=this.ctx.params?.injuryId,h=this.d?.injuryHistory?.find(x=>x.injuryId===id);
        return h?h.history.slice().sort((a,b)=>a.at-b.at):(this.d?.reports??[]).filter(e=>e.injuryId===id);}
    renderVals(){
        const S=this.state,set=o=>this.setState(o),conf=k=>S.confirm===k,ev=this.events(),last=ev.at(-1),rep=this.d?.injuryHistory?.find(x=>x.injuryId===this.ctx.params?.injuryId)?.lastReport??[...ev].reverse().find(e=>e.action==='report')?.report;
        const base={st:{},stl:[],facts:[],prot:[],aff:[],hist:[],levels:[],impacts:[],regions:[],sides:[],newOn:false,toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})};
        if(!this.ctx.params?.injuryId){
            const N=S.ed??{region:null,side:'unspecified',level:'sore',impact:'reduce',note:'',onset:new Date().toISOString().slice(0,10)};
            const chip=(on)=>({on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)'});
            const up=o=>set({ed:{...N,...o}});
            return {...base,title:'Report something',sub:'Training protection, not a diagnosis',view:false,editing:true,newOn:true,
                regions:Object.entries(REG).map(([k,t])=>({t,...chip(N.region===k),pick:()=>up({region:k})})),
                sides:Object.entries({left:'Left',right:'Right',both:'Both',unspecified:'Not one side'}).map(([k,t])=>({t,...chip(N.side===k),pick:()=>up({side:k})})),
                levels:Object.entries(LEVEL).map(([k,t])=>({t,...chip(N.level===k),pick:()=>up({level:k,impact:N.impact===DEFAULT[N.level]?DEFAULT[k]:N.impact})})),
                impacts:Object.entries(IMPACT).map(([k,[t,d]])=>({t,d,on:N.impact===k?'true':'false',bg:N.impact===k?'var(--pc)':'transparent',mark:N.impact===k?'✓':'',pick:()=>up({impact:k})})),
                note:N.note,setNote:e=>this.setState({ed:{...N,...this.state.ed,note:e.target.value}}),
                save:()=>N.region?void this.change('report',{region:N.region,side:N.side,level:N.level,impact:N.impact,note:N.note,onset:N.onset},'Reported · protection is on'):set({toast:'Pick where it hurts'}),
                saveLbl:'Review and report',cancel:()=>this.ctx.go('Injuries')};
        }
        // Fallback for an engine without injuryHistory: no report body for a resolved injury.
        if(!rep&&last?.action==='resolve')return {...base,title:'Resolved injury',sub:'Feels fine since '+D(last.at),view:true,editing:false,
            facts:[{k:'Status',v:'Feels fine since '+D(last.at)}],prot:[{n:'Protection',d:'Ended '+D(last.at)}],affOn:false,histOn:false,
            primary:()=>conf('remove')?void this.change('remove',null,'Removed from journal'):set({confirm:'remove'}),
            primaryLbl:conf('remove')?'Confirm: remove from journal':'Remove from journal',secOn:false,remOn:false};
        if(!rep)return {...base,title:'Injury',sub:this.d?'Not found':'Loading…',view:true,primary:()=>this.ctx.go('Injuries'),primaryLbl:'Back to journal',secOn:false,remOn:false,histOn:false,affOn:false,editing:false};
        const active=last.action==='report',resolved=last.action==='resolve';
        const area=REG[rep.region]??words(rep.part);
        const title=[SIDE[rep.side],SIDE[rep.side]?area.toLowerCase():area].filter(Boolean).join(' ');
        // Affected plan lifts (area overlap).
        PROJ??=compileInjuryCatalogProjection();
        const parts=new Set(rep.region?INJURY_REGIONS[rep.region]:[rep.part]);
        const plan=this.screen.view?.plan,cat=screenOwnLiftCatalog(this.screen),ids=new Set((plan?.weeks??[]).flatMap(w=>shownSessions(plan,w,cat,this.screen.view.doneLifts).flatMap(s=>s.exercises.map(e=>e.exerciseId))));
        const hit=[...ids].filter(id=>(PROJ.exerciseParts?.[id]??[]).some(p=>parts.has(p)));
        const unknown=[...ids].filter(id=>PROJ.unknownExerciseIds?.includes(id));
        const ed=S.ed;
        const chip0=(on)=>({on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)'});
        return {...base,
            title:title.charAt(0).toUpperCase()+title.slice(1),
            sub:'Since '+(rep.onset?D(Date.parse(rep.onset+'T12:00:00')):D(ev[0].at))+' · '+(LEVEL[rep.level]??'no level').toLowerCase()+' · '+(active?'active':resolved?'feels fine':'removed'),
            view:!ed,editing:!!ed,
            facts:[{k:'Where',v:title},{k:'How much',v:LEVEL[rep.level]??'Not rated'},{k:'Started',v:rep.onset?D(Date.parse(rep.onset+'T12:00:00')):'Not given'},...(rep.note?[{k:'Note',v:rep.note}]:[])].map(r=>({r,...r})).map(({k,v})=>({k,v})),
            prot:[{n:IMPACT[rep.impact][0],d:active?IMPACT[rep.impact][1]:'Ended '+D(last.at)},{n:'Ends',d:active?'when you say it feels fine':'Loads come back with your normal progression'}],
            affOn:active&&rep.impact!=='monitor',affT:'Affected lifts in your plan'+(unknown.length?' · '+unknown.length+' not classified':''),
            aff:(hit.length?hit:['none']).map(id=>({t:id==='none'?'None in this plan':exerciseName(this.screen,id)})),
            primary:active?()=>conf('resolve')?void this.change('resolve',null,'Marked as feeling fine'):set({confirm:'resolve'})
                :()=>void this.change('report',rep,'Reopened · same protection as before'),
            primaryLbl:active?(conf('resolve')?'Confirm: feels fine':'Feels fine now'):'Reopen',
            secOn:active,secondary:()=>set({ed:{level:rep.level??'sore',impact:rep.impact,note:rep.note??''},confirm:null}),secondaryLbl:'Change protection',
            remOn:resolved,removeLbl:conf('remove')?'Confirm: remove from journal':'Remove from journal',
            remove:()=>conf('remove')?void this.change('remove',null,'Removed from journal'):set({confirm:'remove'}),
            histOn:ev.length>1,hist:[...ev].reverse().map(e=>({n:ACT[e.action]+' · '+D(e.at),d:e.report?(LEVEL[e.report.level]??'')+' · '+IMPACT[e.report.impact][0]:''})),
            levels:Object.entries(LEVEL).map(([k,t])=>({t,...chip0(ed?.level===k),pick:()=>set({ed:{...ed,level:k,impact:ed.impact===DEFAULT[ed.level]?DEFAULT[k]:ed.impact}})})),
            impacts:Object.entries(IMPACT).map(([k,[t,d]])=>({t,d,on:ed?.impact===k?'true':'false',bg:ed?.impact===k?'var(--pc)':'transparent',mark:ed?.impact===k?'✓':'',pick:()=>set({ed:{...ed,impact:k}})})),
            note:ed?.note??'',setNote:e=>this.setState({ed:{...this.state.ed,note:e.target.value}}),
            save:()=>void this.change('report',{...rep,level:ed.level,impact:ed.impact,note:ed.note},'Protection updated'),saveLbl:'Review and save',
            cancel:()=>set({ed:null})
        };
    }
}
