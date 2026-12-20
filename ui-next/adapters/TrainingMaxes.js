// Training maxes — board TrainingMaxes. Read-only overview of the active plan's
// approved percentage bases (plan.trainingMaxBases) and the lifts that still
// need one (readInitialPercentageOptions: initial, late-entry and in-week
// discovery scopes). Setting or renewing a max stays in Prep's reviewed basis
// panel. One exception, reviewed by the engine: a stale initial max (42+ days
// old, wholly unissued) can be replaced from a fresh logged set on the same
// equipment — readPercentageDiscovery({mode:'replace_stale'}) → exact basis
// review → second tap approves. The athlete picks 90% or 85%.
import {Adapter} from '../board.js';
import {exerciseName,sessionTitle} from '../models/today.mjs';

const num=v=>Math.round(v*100)/100;
const day=t=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric'});
const KIND={training_max:'Training max',absolute_load:'Starting weight'};
const STALE_MS=42*864e5;
const line=(x,i)=>({...x,line:i?'1px solid var(--schh)':'0'});

export class TrainingMaxesAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={toast:'',pct:{},rv:{},kept:{}};this.o=null;this.g=null;this.h=null;}
    mount(){void this.load();}
    async load(){
        const [o,g]=await Promise.all([
            this.fetch(rev=>this.session.readInitialPercentageOptions({workspaceRevision:rev})),
            this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev}))]);
        const h=await this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,offset:0,limit:30}));
        this.o=o?.status==='initial_percentage_options_ready'?o:null;this.g=g;this.h=h?.status==='training_history_ready'?h:null;this.forceUpdate();
    }
    // Newest performed set on the same lift and equipment after the max was approved.
    freshSource(b){
        const id=b.identity;
        for(const w of this.h?.workouts??[]){if((w.finishedAt??0)<=b.approvedAt)continue;
            const r=[...w.rows].reverse().find(x=>x.status==='performed'&&x.actual?.load>0&&x.identity?.exerciseId===id.exerciseId&&x.identity.gymId===id.gymId&&
                x.identity.equipmentInstanceId===id.equipmentInstanceId&&x.identity.attachmentId===id.attachmentId);
            if(r)return {workoutId:w.workoutId,rowId:r.id,actual:r.actual};}
        return null;
    }
    staleArgs(b,src,pct){const id=b.identity;return {workspaceRevision:this.screen.workspaceRevision,scopeId:JSON.stringify([b.blockId,id.slotId,id.exerciseId]),
        gymId:id.gymId,equipmentInstanceId:id.equipmentInstanceId,attachmentId:id.attachmentId,mode:'replace_stale',
        discoverySource:{workoutId:src.workoutId,rowId:src.rowId},trainingMaxPercent:pct};}
    async staleGo(b,src){
        const k=b.identity.slotId,S=this.state,pct=S.pct[k]??90,cur=S.rv[k];
        if(cur?.review){
            const a=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:cur.review.approvalFingerprint}));
            const ok=a?.status==='transaction_committed';
            this.setState({rv:{...S.rv,[k]:null},toast:ok?'Max updated to '+num(cur.load)+' '+b.unit+'. Earlier max kept in history.':'Not saved · '+String(a?.reason??a?.status).toLowerCase().replace(/_/g,' ')});
            await this.load();return;
        }
        const d=await this.run(()=>this.session.readPercentageDiscovery({...this.staleArgs(b,src,pct),planId:b.planId}),{refresh:false});
        if(d?.status!=='stale_training_max_review'){this.setState({rv:{...S.rv,[k]:{bad:'This set can’t replace the max · '+String(d?.reason??d?.status).toLowerCase().replace(/_/g,' ')}}});return;}
        const r=await this.run(()=>this.session.reviewInitialPercentageBasis({...this.staleArgs(b,src,pct),load:d.proposedLoad}),{refresh:false});
        if(r?.status!=='operation_review'){this.setState({rv:{...S.rv,[k]:{bad:'Not accepted · '+String(r?.reason??r?.status).toLowerCase().replace(/_/g,' ')}}});return;}
        this.setState({rv:{...S.rv,[k]:{review:r,load:d.proposedLoad,prev:d.previousBasis?.load??b.load,days:d.daysSinceApproval}}});
    }
    equip(id){const b=id.identity;const gym=this.g?.registry?.gyms?.find(x=>x.id===b.gymId);
        const v=gym?.movements?.find(m=>m.exerciseId===b.exerciseId)?.variants?.find(x=>x.id===b.equipmentInstanceId);
        const l=v?.label??v?.name??null;return l&&l!=='Standard'?l:null;}
    dayName(slotId){const d=slotId.split(':')[0],ses=this.screen.view?.plan?.weeks?.[0]?.sessions?.find(x=>x.dayId===d);return ses?sessionTitle(ses):null;}
    renderVals(){
        const s=this.screen,plan=s.view?.plan,S=this.state,set=o=>this.setState(o);
        const today=new Set((s.view?.nextSession?.session?.exercises??[]).map(e=>e.slotId));
        const bases=(plan?.trainingMaxBases??[]).filter(b=>b.approved);
        // Latest approved basis per slot (a renewal supersedes the earlier block's).
        const by=new Map();for(const b of bases){const k=b.identity.slotId;if(!by.has(k)||by.get(k).approvedAt<b.approvedAt)by.set(k,b);}
        const maxes=[...by.values()].sort((a,b)=>a.identity.slotId.localeCompare(b.identity.slotId,undefined,{numeric:true})).map((b,i)=>line({
            n:exerciseName(s,b.identity.exerciseId),
            d:[this.dayName(b.identity.slotId),'approved '+day(b.approvedAt),this.equip(b)].filter(Boolean).join(' · '),
            v:String(num(b.load)),u:b.unit,go:()=>this.ctx.go('LiftDetail',{exerciseId:b.identity.exerciseId})},i));
        const o=this.o,need=[
            ...(o?.lateEntryScopes??[]).map(x=>({...x,why:'skipped in week 1'})),
            ...(o?.inWeekDiscoveryScopes??[]).map(x=>({...x,why:'not set before the block started'})),
            ...(o?.scopes??[]).filter(x=>!by.has(x.slotId)).map(x=>({...x,why:'set it before its first workout'}))];
        const seen=new Set(),needs=need.filter(x=>!seen.has(x.slotId)&&seen.add(x.slotId)).map(x=>{const t=today.has(x.slotId);
            return {n:exerciseName(s,x.slotId.split(':').slice(1).join(':')),d:[this.dayName(x.slotId),x.why].filter(Boolean).join(' · ')+(t?' · it’s in today’s workout':''),
                act:'Set it',actOn:t||!x.discoveryOnly,go:()=>this.ctx.go('WorkoutPrep')};});
        const names=[...new Set((plan?.weeks??[]).map(w=>w.blockId))].length;
        const now=Date.parse((s.view?.calendar?.today??new Date().toISOString().slice(0,10))+'T12:00:00Z');
        const stales=[...by.values()].filter(b=>b.kind==='training_max'&&now-b.approvedAt>=STALE_MS&&!S.kept[b.identity.slotId]).map(b=>{
            const src=this.freshSource(b);if(!src)return null;
            const k=b.identity.slotId,pct=S.pct[k]??90,rv=S.rv[k],wk=Math.floor((now-b.approvedAt)/(7*864e5));
            const pick=v=>()=>this.setState({pct:{...S.pct,[k]:v},rv:{...S.rv,[k]:null}});
            const c=v=>({['on'+v]:pct===v?'true':'false',['bg'+v]:pct===v?'var(--otc)':'transparent',['fg'+v]:pct===v?'var(--tc)':'inherit',['p'+v]:pick(v)});
            return {t:exerciseName(s,b.identity.exerciseId)+' max is from '+wk+' weeks ago',
                d:'A recent set, '+num(src.actual.load)+' × '+src.actual.reps+(src.actual.rir!=null?' with '+src.actual.rir+' left':'')+', gives a fresh estimate. Nothing already issued changes.',
                ...c(90),...c(85),revOn:!!rv,
                rev:rv?.bad??(rv?'New max '+num(rv.load)+' '+b.unit+' at '+pct+'% (was '+num(rv.prev)+'). Tap Approve to use it.':''),
                goT:rv?.review?'Approve':'Review',go:()=>void this.staleGo(b,src),
                keepT:'Keep '+num(b.load),keep:()=>this.setState({kept:{...S.kept,[k]:true}})};}).filter(Boolean);
        return {
            stales,
            sub:'Your program’s loads are percentages of these',
            // Prototype-only controls (basis choice, wave, variants, stale-max suggestion) await engine support.
            engOn:false,a:{b2:()=>{},b3:()=>{}},
            toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''}),
            needOn:needs.length>0,needT:needs.length===1?'1 lift needs its max':needs.length+' lifts need their max',needs,
            maxOn:maxes.length>0,maxT:(plan?'Block '+names+' · '+maxes.length+(maxes.length===1?' max':' maxes'):''),maxes,
            emptyOn:!maxes.length&&!needs.length,
            emptyT:plan?'Your program doesn’t use percentage lifts. Maxes appear here when a 5/3/1, Rippler, GZCLP or similar block is running.':'Start a program that uses percentages to see your maxes here.',
            rules:[['From one set','A calibration set of about 5 reps with 1–4 left gives an estimate; your max is 90% of it.'],
                ['Or from a recent set','Before a block starts you can use a clean logged set, or enter a weight you know.'],
                ['Waves come from your program','Each week’s percentages are set by the program (5/3/1, Rippler, GZCLP…).'],
                ['Per lift and equipment','A barbell max doesn’t carry to dumbbells; each keeps its own.'],
                ['New maxes are reviewed','At the end of a block you approve the next max. Nothing changes on its own.']].map(([k,v],i)=>line({k,v},i))
        };
    }
}
