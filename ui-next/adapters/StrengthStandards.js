// Strength standards — board StrengthStandards. Everything comes from
// readStrengthDashboard: standards (heuristic table by bodyweight, sex and age;
// levels, thresholds, next milestone per reference lift; pattern scores and an
// overall score) and clubs (lifted = real logged singles; estimated = e1RM,
// never counted as membership). The equipment identity used for each lift is
// the first engine choice (a display selection, never stored).
// Bodyweight / sex / age edits are reviewed profile events (weigh_in, profile).
import {Adapter} from '../board.js';
import {exerciseName} from '../models/today.mjs';

const LV=['Untrained','Beginner','Novice','Intermediate','Advanced','Elite'];
const COL=['var(--schh)','#C9C2B8','#E3C27A','#D9A17C','#B5654C','#7A2E1D'];
const R=n=>Math.round(n);
const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const wave=(W,p,H=12,A=3,L=22)=>{const x1=Math.max(0,Math.min(1,p))*W,y=H/2;let d='M0,'+y;for(let x=2;x<=x1;x+=2)d+=' L'+x+','+(y+A*Math.sin(x/L*2*Math.PI)).toFixed(2);
    const gap=p>0&&p<1?8:0;return {on:d,off:x1+gap<W?'M'+(x1+gap)+','+y+' L'+W+','+y:'M0,0'};};
const TIERS=[600,800,1000,1200,1500];
const BIG3={back_squat:'squat',barbell_bench:'bench',conventional_deadlift:'deadlift'};

// The dashboard with each standard and lift pinned to its first equipment choice
// (the same selection the You page summarises, so both show one score).
export async function readStrengthSelected(a){
    let d=await a.fetch(rev=>a.session.readStrengthDashboard({workspaceRevision:rev}));
    if(d?.status==='strength_dashboard_ready'){
        const ss=Object.fromEntries(Object.entries(d.standards?.choices??{}).filter(([,v])=>v.length).map(([k,v])=>[k,v[0].scope]));
        const ls=Object.fromEntries(Object.entries(d.lifts?.choices??{}).filter(([,v])=>v.length).map(([k,v])=>[k,v[0].scope]));
        d=await a.fetch(rev=>a.session.readStrengthDashboard({workspaceRevision:rev,standardSelections:ss,liftSelections:ls}));
    }
    return d;
}

export class StrengthStandardsAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={basis:'e1',editing:false,draft:null,toast:''};this.d=null;this.p=null;}
    mount(){void this.load();}
    async load(){
        const p=await this.fetch(rev=>this.session.readProfileDashboard({workspaceRevision:rev}));this.p=p?.profile??null;
        const d=await readStrengthSelected(this);
        this.d=d?.status==='strength_dashboard_ready'?d:null;this.forceUpdate();
    }
    async profileChange(type,value,previousEventId){
        const s=this.screen;
        const rv=await this.run(()=>this.session.reviewProfileChange({workspaceRevision:s.workspaceRevision,type,value,previousEventId}),{refresh:false});
        if(!rv?.approvalFingerprint)return 'Not saved · '+words(rv?.reason);
        const a=await this.run(()=>this.session.acceptProfileChange({fingerprint:rv.approvalFingerprint,accepted:true}));
        return a?.status==='profile_event_ready'?null:'Not saved · '+words(a?.reason);
    }
    async done(){
        const D=this.state.draft,p=this.p,unit=this.d?.displayUnit??'lb';
        if(!D||!p){this.setState({editing:false});return;}
        let err=null;
        if(D.bw!==R(p.bodyWeight?.value??0))
            err=await this.profileChange('weigh_in',{measurementId:'w-'+Date.now().toString(36),observedAt:Date.now()-1000,mass:{value:D.bw,unit}},null);
        const age=p.age,sex=p.settings?.reference;
        if(!err&&(D.sex!==sex||D.age!==age)){
            // Age is stored as an estimated birth date (mid-year), never a guessed exact birthday.
            const birthDate=D.age===age&&p.settings?.birthDate?p.settings.birthDate:(new Date().getFullYear()-D.age)+'-07-01';
            err=await this.profileChange('profile',{...p.settings,reference:D.sex,birthDate,birthEstimated:D.age===age?p.settings.birthEstimated:true},p.profileEventId??null);
        }
        this.setState({editing:false,draft:null,toast:err??'Saved'});await this.load();
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),d=this.d,p=this.p,scr=this.screen,unit=d?.displayUnit??'lb';
        const st=d?.standards,ready=st?.status==='strength_standards_ready';
        const bw=R(p?.bodyWeight?.value??0),sex=p?.settings?.reference??null,age=p?.age??null;
        const D=S.draft??{bw:bw||180,sex:sex??'male',age:age??30};
        const est=S.basis==='e1';
        // Lift rows (one per selected reference lift).
        const actualOf=r=>{const k=BIG3[r.identity.exerciseId];return k?d.lifts.lifts[k]?.actualSingle?.load??null:null;};
        const rows=(ready?st.selected:[]).map(r=>{const v=est?r.sourceLoad:actualOf(r);
            if(v==null)return {r,v:null};
            const th=r.thresholds,idx=th.filter(t=>v>=t).length,lo=idx===0?0:th[idx-1],hi=idx<5?th[idx]:th[4]*1.15;
            return {r,v,th,idx,within:Math.max(0,Math.min(1,(v-lo)/(hi-lo)))};});
        const score=ready?st.overall:null;
        const weak=ready&&st.patterns.length?st.patterns.reduce((a,b)=>b.score<a.score?b:a):null;
        const wr=weak&&st.selected.find(x=>x.scope===weak.scope);
        const club=est?d?.estimated:d?.lifted,cTot=R(club?.total??0);
        const nextTier=TIERS.find(t=>cTot<t)??1500,prevTier=[...TIERS].reverse().find(t=>cTot>=t)??0;
        const reached=new Set((d?.lifted?.reached??[]).map(Number));
        const missing=!p?.bodyWeight||!sex;
        return {
            score:score??0,scoreDash:((score??0)/100*276.5).toFixed(1)+' 276.5',
            overall:ready?(st.overallLevel??'—'):missing?'Add your details':'Not enough lifts yet',
            cohort:ready?((st.reference==='female'?'Women':st.reference==='male'?'Men':'Unadjusted')+(st.age?', age '+st.age:'')+', '+bw+' '+unit+' · '+(est?'best e1RM':'heaviest logged')+
                (st.missingPatterns?.length?' · no '+st.missingPatterns.join(', ')+' lift yet':'')):
                missing?'Standards need your bodyweight and sex. Age only refines them.':'Log squat, bench, deadlift or overhead press to see standards.',
            profile:[['Bodyweight',bw?bw+' '+unit:'Add'],['Sex',sex==='female'?'Female':sex==='male'?'Male':sex==='unadjusted'?'Not adjusted':'Add'],['Age',age!=null?String(age):'Add']]
                .map(([l,v])=>({l,v,edit:()=>set({editing:true,draft:{...D}})})),
            editing:S.editing,doneEdit:()=>void this.done(),bw:D.bw,age:D.age,
            bwDn:()=>set({draft:{...D,bw:Math.max(50,D.bw-1)}}),bwUp:()=>set({draft:{...D,bw:Math.min(700,D.bw+1)}}),
            ageDn:()=>set({draft:{...D,age:Math.max(14,D.age-1)}}),ageUp:()=>set({draft:{...D,age:Math.min(90,D.age+1)}}),
            sexes:[['male','Male'],['female','Female']].map(([v,t])=>({t,on:D.sex===v?'true':'false',bg:D.sex===v?'var(--s)':'transparent',pick:()=>set({draft:{...D,sex:v}})})),
            next:!!wr?.nextMilestone,nextT:wr?.nextMilestone?exerciseName(scr,wr.identity.exerciseId)+' '+wr.nextMilestone.load+' '+unit+' → '+wr.nextMilestone.level:'',
            nextD:wr?.nextMilestone?'Now '+R(wr.sourceLoad)+' '+unit+(wr.estimated1RM?' (estimated)':'')+' · +'+R(wr.nextMilestone.load-wr.sourceLoad)+' '+unit+' moves your score the most':'',
            basis:[['e1','Estimated'],['act','Logged']].map(([v,t],i)=>{const on=S.basis===v;return {t,on:on?'true':'false',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',
                r:on?'12px':(i?'6px 18px 18px 6px':'18px 6px 6px 18px'),pick:()=>set({basis:v})};}),
            lifts:rows.map(({r,v,th,idx,within})=>v==null?{n:exerciseName(scr,r.identity.exerciseId),v:'—',x:'',pos:'0%',lvl:'No logged single',to:'Log a heavy single to see this',
                bands:COL.map(()=>({c:'var(--schh)'}))}:{n:exerciseName(scr,r.identity.exerciseId),v:R(v)+' '+unit,x:bw?(v/bw).toFixed(2)+'× bw':'',
                pos:((idx+within)/6*100).toFixed(1)+'%',lvl:LV[idx]+(est&&r.estimated1RM?' · estimated':''),
                to:idx<5?'+'+R(th[idx]-v)+' '+unit+' to '+LV[idx+1]:'Top of the table',bands:COL.map((c,i)=>({c:i<=idx?c:'var(--schh)'}))}),
            legend:LV.map((t,i)=>({t,c:COL[i]})),
            clubTotal:cTot.toLocaleString('en-US')+' '+unit,clubBasis:est?'estimated · e1RM total':'actual · heaviest logged',
            clubWave:wave(318,(cTot-prevTier)/(nextTier-prevTier||1)),clubPct:R((cTot-prevTier)/(nextTier-prevTier||1)*100)+'%',clubNext:nextTier.toLocaleString('en-US')+' lb club',
            clubLine:!club?.hasAny?'Log squat, bench and deadlift to start a club total':cTot>=1500?'All tiers reached':(nextTier-cTot)+' lb to the '+nextTier.toLocaleString('en-US')+' lb club'+(est?' (estimate only; doesn’t count)':''),
            tiers:TIERS.map(t=>{const got=!est&&(reached.has(t)||cTot>=t)&&d?.lifted?.complete,estHit=est&&cTot>=t;
                return {t:t.toLocaleString('en-US')+(got?' ✓':''),r:got?'12px':'999px',bg:got?'var(--p)':(estHit?'var(--tc)':'var(--sch)'),fg:got?'var(--op)':(estHit?'var(--otc)':'var(--osv)')};}),
            clubRows:(club?.rows??[]).map(x=>({n:x.label,d:est?'e1RM':'logged',v:x.has?R(x.val)+' '+unit:'—'})),
            deadOn:!!S.toast,deadMsg:S.toast,deadHide:()=>set({toast:''}),toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})
        };
    }
}
