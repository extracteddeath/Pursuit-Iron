// Volume — board VolumeAnalytics. Per-muscle weekly sets from the engine:
// actual direct and fractional (credited) volume per completed week
// (readCoachComparability → weeks[].directAndFractional, thousandths of a set)
// and the plan's own ledger for that week (plan.weeks[].audit.ledgers:
// actual = planned direct sets, min–max = this program's range for the muscle).
// Read-only; no universal MEV/MRV claims and no recommendations.
import {Adapter} from '../board.js';

const LABEL={chest:'Chest',back:'Back',lats:'Lats',upper_back:'Upper back',side_delts:'Side delts',rear_delts:'Rear delts',front_delts:'Front delts',biceps:'Biceps',
    triceps:'Triceps',quads:'Quads',hamstrings:'Hamstrings',glutes:'Glutes',calves:'Calves',core:'Abs',traps:'Traps',forearms:'Forearms',adductors:'Adductors',
    abductors:'Abductors',neck:'Neck',lower_back:'Lower back'};
const WHY={PRESCRIPTION_OR_EQUIPMENT_CONTEXT_CHANGED:'the plan or equipment changed',INELIGIBLE_EXPOSURES:'some sets can’t be compared',
    COMPARABLE_WINDOW_INTERRUPTED:'a week in between didn’t count',UNVERIFIED_COMPARABLE_LOAD:'loads weren’t from registered equipment',EFFORT_UNKNOWN:'reps left weren’t logged',
    INCOMPLETE_WORK:'sets were skipped',CLOCK_INTERRUPTED:'a workout was interrupted',TIME_LIMITED:'a session was shortened',SUPPLEMENTAL_WORK:'extra sets were added',
    TEMPORARY_OR_RETURN_EXPOSURE:'a temporary change or comeback session',MIXED_EQUIPMENT:'equipment was mixed'};
const k=v=>Math.round((v??0)/100)/10;   // thousandths → sets, one decimal
const n=v=>Number.isInteger(v)?String(v):v.toFixed(1);

export class VolumeAnalyticsAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={wk:null,mode:2,toast:''};this.c=null;}
    mount(){void this.load();}
    async load(){const c=await this.fetch(rev=>this.session.readCoachComparability({workspaceRevision:rev}));
        this.c=c?.status==='volume_observation_ready'?c:null;this.forceUpdate();}
    renderVals(){
        const S=this.state,set=o=>this.setState(o),plan=this.screen.view?.plan;
        const weeks=(this.c?.weeks??[]).slice(-8);
        const base={sub:'Weekly working sets',toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''}),weeks:[],modes:[],rows:[],trend:[],noteOn:false,noteT:'',noteD:'',legend:'',trendT:'',trendNote:''};
        if(!weeks.length)return {...base,noteOn:true,noteT:'No finished weeks yet',noteD:this.c?'Volume shows here once you finish a week of your program.':'This program doesn’t report weekly volume.'};
        const wi=S.wk??weeks.length-1,w=weeks[wi],mode=S.mode;
        const led=Object.fromEntries((plan?.weeks?.find(x=>x.id===w.weekId)?.audit?.ledgers??[]).filter(l=>l.id.startsWith('direct.')).map(l=>[l.id.slice(7),l]));
        const df=w.directAndFractional??{};
        // Back is shown as lats, upper back and lower back (as on the plan);
        // regional credited work comes from the region ledgers.
        const fr=m=>df[(m==='lats'||m==='upper_back')&&df['region.'+m]!==undefined?'region.'+m:'fractional.'+m];
        const muscles=Object.keys(LABEL).filter(m=>m!=='back'&&((df['direct.'+m]??0)>0||(led[m]?.actual??0)>0||(fr(m)??0)>0));
        const top=Math.max(12,...muscles.map(m=>Math.max(k(fr(m)),k(led[m]?.max),k(led[m]?.actual))));
        const pc=v=>(Math.min(v,top)/top*100).toFixed(1)+'%';
        const rows=muscles.map(m=>{const d=k(df['direct.'+m]),f=k(fr(m)),c=Math.max(0,Math.round((f-d)*10)/10),l=led[m],p=k(l?.actual);
            const lo=k(l?.min),hi=k(l?.max);
            return {m:LABEL[m],d:mode===1?(l?'plan '+n(p):'not planned'):mode===0?n(d)+' direct + '+n(c)+' credited':n(d)+' direct + '+n(c)+' credited'+(l?' · plan '+n(p):''),
                bandL:pc(lo),bandW:(Math.max(0,parseFloat(pc(hi))-parseFloat(pc(lo)))).toFixed(1)+'%',dirW:mode===1?'0%':pc(d),credW:mode===1?'0%':pc(c),
                planL:l?pc(p):'0%',planC:mode===0||!l?'transparent':'var(--os)',sort:-(d+c)};}).sort((a,b)=>a.sort-b.sort);
        const inRange=x=>{const l2=Object.fromEntries((plan?.weeks?.find(y=>y.id===x.weekId)?.audit?.ledgers??[]).filter(l=>l.id.startsWith('direct.')&&l.actual>0).map(l=>[l.id.slice(7),l]));
            const ms=Object.keys(l2);return {n:ms.filter(m=>{const d=k(x.directAndFractional?.['direct.'+m]);return d>=k(l2[m].min)&&d<=k(l2[m].max);}).length,of:ms.length};};
        const tr=weeks.map(inRange),maxOf=Math.max(1,...tr.map(t=>t.of));
        const cmp=this.c.comparability?.weeks?.find(x=>x.weekId===w.weekId);
        const why=[...new Set([...(cmp?.reasons??[]),...(cmp?.excluded??[]).flatMap(x=>x.reasons)])].map(x=>WHY[x]??x.toLowerCase().replace(/_/g,' '));
        return {...base,
            weeks:weeks.map((x,i)=>({t:'W'+(i+1+Math.max(0,(this.c.weeks.length-weeks.length))),on:wi===i?'true':'false',r:wi===i?'12px':'999px',bg:wi===i?'var(--p)':'var(--sch)',fg:wi===i?'var(--op)':'var(--os)',pick:()=>set({wk:i})})),
            modes:['Actual','Planned','Both'].map((t,i)=>({t,on:mode===i?'true':'false',bg:mode===i?'var(--s)':'transparent',pick:()=>set({mode:i})})),
            noteOn:w.comparable===false,noteT:'This week isn’t used to judge your volume',noteD:why.length?'Because '+why.slice(0,3).join('; ')+'. It still counts toward what you did.':'It still counts toward what you did.',
            rows,
            legend:'Solid: sets that train the muscle directly. Faded: credited indirect work at a fraction. Line: planned. Shaded band: your program’s range for that muscle, not a universal guideline.',
            trendT:'Muscles in your program’s range',
            trend:tr.map((t,i)=>({v:String(t.n),l:'W'+(i+1+Math.max(0,(this.c.weeks.length-weeks.length))),h:(t.n/maxOf*70).toFixed(0)+'%',bg:i===wi?'var(--p)':'var(--pc)'})),
            sub:'Weekly working sets · '+weeks.length+(weeks.length===1?' week':' weeks'),
            trendNote:'Out of the '+maxOf+' muscles your program trains directly. '+w.workingSets+' working sets this week.'};
    }
}
