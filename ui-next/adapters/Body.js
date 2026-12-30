// Body — board Body (spec board; Weight / Measurements / Photos tabs).
// readProfileDashboard: weigh-ins (profile.weights, weight trend with weekly
// averages) and body measurements (profile.bodyMeasurements, per-site trends).
// Every add / remove is a reviewed profile event (weigh_in / remove_weigh_in,
// body_measurement / remove_body_measurement); remove asks for a second tap.
// Missing weeks are never interpolated. Health Connect sync and progress photos
// are native-only (prototype) — the web says so.
import {plainReason} from '../models/plain-reason.mjs';
import {Adapter} from '../board.js';

const words=plainReason;
const SITES=[['waist','Waist'],['chest','Chest'],['arms','Arm'],['thighs','Thigh'],['hips','Hips'],['shoulders','Shoulders'],['calves','Calf'],['neck','Neck'],['body_fat','Body fat']];
const SITE=Object.fromEntries(SITES);
const fmt=n=>Number.isInteger(n)?String(n):String(Number(n.toFixed(1)));
const day=t=>{const d=new Date(t),n=new Date();return d.toDateString()===n.toDateString()?'Today':d.toLocaleDateString('en-US',{month:'short',day:'numeric'});};
const ymd=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const id=()=>'b-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);

export class BodyAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={tab:0,site:null,ed:null,vals:{},rm:null,toast:''};this.p=null;this.trend=null;}
    mount(){void this.load();}
    async load(){
        const p=await this.fetch(rev=>this.session.readProfileDashboard({workspaceRevision:rev}));
        this.p=p?.status==='training_profile_dashboard_ready'||p?.profile?p:null;this.forceUpdate();
    }
    async change(type,value,previousEventId,label){
        const s=this.screen;
        const rv=await this.run(()=>this.session.reviewProfileChange({workspaceRevision:s.workspaceRevision,type,value,previousEventId}),{refresh:false});
        if(!rv?.approvalFingerprint){this.setState({toast:'Not saved · '+words(rv?.reason)});return false;}
        const a=await this.run(()=>this.session.acceptProfileChange({fingerprint:rv.approvalFingerprint,accepted:true}));
        const ok=a?.status==='profile_event_ready';this.setState({toast:ok?label:'Not saved · '+words(a?.reason),rm:null});
        await this.load();return ok;
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),P=this.p?.profile,unit=this.p?.displayUnit??'lb',lu=unit==='kg'?'cm':'in';
        const tabs=['Weight','Measurements','Photos'].map((t,k)=>({t,on:k===S.tab?'true':'false',bg:k===S.tab?'var(--s)':'transparent',pick:()=>set({tab:k,ed:null,rm:null})}));
        const chart=series=>{const vs=series.map(p=>p.v),lo=Math.min(...vs),hi=Math.max(...vs),sp=hi-lo||1;
            const pts=series.map((p,i)=>({x:series.length>1?Math.round(i*326/(series.length-1)):163,y:hi===lo?70:Math.round(127-(p.v-lo)/sp*114)}));
            return {hasChart:series.length>=2,pts:pts.map(p=>p.x+','+p.y).join(' '),dots:pts,from:series[0]?day(series[0].t):'',to:series.at(-1)?day(series.at(-1).t):''};};
        const rmAct=(key,label,go)=>({hasAct:true,actLbl:'Remove '+label,actTxt:S.rm===key?'Confirm remove':'Remove',actBg:S.rm===key?'var(--errc,var(--err))':'transparent',actFg:S.rm===key?'var(--onerrc,#fff)':'var(--p)',
            act:()=>S.rm===key?void go():set({rm:key})});
        let v={big:'—',bigSub:'',hasChart:false,pts:'',dots:[],from:'',to:'',rows:[],emptyTxt:'',canAdd:false,addLbl:'',add:()=>{},sites:[],photoT:'',photoD:'',chartAria:''};
        if(S.tab===0){
            const ws=(P?.weights??[]).slice().sort((a,b)=>a.observedAt-b.observedAt);
            const conv=m=>m.unit===unit?m.value:unit==='kg'?m.value*0.45359237:m.value/0.45359237;
            const series=ws.map(w=>({t:w.observedAt,v:conv(w.mass)}));
            const wk=this.p?.weight?.weeks?.find(w=>w.weekIndex===0);
            v={...v,...chart(series),chartAria:'Bodyweight over '+series.length+' entries',
                big:series.length?fmt(series.at(-1).v):'—',bigSub:series.length?unit+(wk?' · this week’s avg '+fmt(wk.average):''):'No weigh-ins yet',
                rows:ws.slice().reverse().slice(0,30).map(w=>({n:day(w.observedAt),d:fmt(conv(w.mass))+' '+unit+' · entered by you',
                    ...rmAct('w:'+w.measurementId,'weigh-in',()=>this.change('remove_weigh_in',{measurementId:w.measurementId},w.eventId,'Weigh-in removed'))})),
                emptyTxt:'Log your weight to see a trend. Weeks you skip stay empty; nothing is filled in.',
                canAdd:true,addLbl:'Log weight',add:()=>set({ed:{kind:'weight'},vals:{value:series.length?fmt(series.at(-1).v):'',date:ymd(Date.now())}})};
        }else if(S.tab===1){
            const ms=(P?.bodyMeasurements??[]);const present=[...new Set(ms.map(m=>m.site))];
            const site=S.site&&present.includes(S.site)?S.site:present[0]??null;
            const conv=m=>m.unit===lu||m.unit==='percent'?m.value:lu==='cm'?m.value*2.54:m.value/2.54;
            const sel=ms.filter(m=>m.site===site).sort((a,b)=>a.observedAt-b.observedAt),series=sel.map(m=>({t:m.observedAt,v:conv(m.measurement??m)}));
            const u=site==='body_fat'?'%':lu;
            v={...v,...chart(series),chartAria:(SITE[site]??site)+' over '+series.length+' entries',
                sites:present.map(x=>{const on=x===site;return {t:SITE[x]??words(x),on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',pick:()=>set({site:x,rm:null})};}),
                big:series.length?fmt(series.at(-1).v):'—',bigSub:site?u+' · '+(SITE[site]??site)+(series.length>1?' · '+(series.at(-1).v-series[0].v>=0?'+':'')+fmt(series.at(-1).v-series[0].v)+' since '+day(series[0].t):''):'No measurements yet',
                rows:sel.slice().reverse().map(m=>({n:day(m.observedAt),d:fmt(conv(m.measurement??m))+' '+u,
                    ...rmAct('m:'+m.measurementId,'measurement',()=>this.change('remove_body_measurement',{measurementId:m.measurementId},m.eventId,'Measurement removed'))})),
                emptyTxt:'Track waist, chest, arms and more. Each site keeps its own history.',
                canAdd:true,addLbl:'Add measurement',add:()=>set({ed:{kind:'measure'},vals:{site:site??'waist',value:'',date:ymd(Date.now())}})};
        }else{
            v={...v,photoT:'Progress photos are in the Android app',photoD:'Photos stay on your phone there, outside program codes and never shared. The web app doesn’t store photos.'};
        }
        // Editor
        const ed=S.ed,V=S.vals,fl=(k,l,type='text')=>({k,l,type,v:V[k]??'',set:e=>this.setState({vals:{...this.state.vals,[k]:e.target.value}})});
        let fields=[],save=()=>{},edT='',edNote='',siteChips=[];
        if(ed){
            const n=Number(V.value),when=V.date===ymd(Date.now())?Date.now()-1000:Date.parse(V.date+'T12:00:00');
            const bad=!(n>0)||!Number.isFinite(when)||when>Date.now();
            if(ed.kind==='weight'){edT='Log weight';fields=[fl('value','Weight · '+unit),fl('date','Date','date')];
                edNote='Entries can’t be in the future. A later edit replaces nothing: remove a wrong entry and log it again.';
                save=()=>bad?set({toast:'Enter a weight and a date that isn’t in the future'}):
                    void this.change('weigh_in',{measurementId:id(),observedAt:when,mass:{value:n,unit}},null,'Weight logged').then(ok=>ok&&set({ed:null}));}
            else{const su=V.site==='body_fat'?'percent':lu;edT='Add measurement';
                siteChips=SITES.map(([k,t])=>{const on=V.site===k;return {t,on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',pick:()=>this.setState({vals:{...V,site:k}})};});
                fields=[fl('value',(SITE[V.site]??V.site)+' · '+(su==='percent'?'%':su)),fl('date','Date','date')];
                edNote='Measure the same way each time, relaxed, at the same time of day.';
                save=()=>bad||su==='percent'&&n>=100?set({toast:'Enter a value and a date that isn’t in the future'}):
                    void this.change('body_measurement',{measurementId:id(),observedAt:when,site:V.site,measurement:{value:n,unit:su}},null,'Measurement added').then(ok=>ok&&set({ed:null,site:V.site}));}
        }
        return {st:{},stl:[],tabs,t0:S.tab===0,t1:S.tab===1,t2:S.tab===2,list:!ed,editing:!!ed,
            ...v,hasRows:!ed&&v.rows.length>0,emptyOn:!ed&&S.tab<2&&!v.rows.length,
            edT,edSites:ed?.kind==='measure',siteChips,fields,edNote,save,saveLbl:'Save',cancel:()=>set({ed:null}),
            a:{},toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})};
    }
}
