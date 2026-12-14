// Training maxes — board TrainingMaxes. Read-only overview of the active plan's
// approved percentage bases (plan.trainingMaxBases) and the lifts that still
// need one (readInitialPercentageOptions: initial, late-entry and in-week
// discovery scopes). Setting or renewing a max stays in Prep's reviewed basis
// panel; this screen never edits, estimates or suggests a number.
import {Adapter} from '../board.js';
import {exerciseName,sessionTitle} from '../models/today.mjs';

const num=v=>Math.round(v*100)/100;
const day=t=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric'});
const KIND={training_max:'Training max',absolute_load:'Starting weight'};
const line=(x,i)=>({...x,line:i?'1px solid var(--schh)':'0'});

export class TrainingMaxesAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={toast:''};this.o=null;this.g=null;}
    mount(){void this.load();}
    async load(){
        const [o,g]=await Promise.all([
            this.fetch(rev=>this.session.readInitialPercentageOptions({workspaceRevision:rev})),
            this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev}))]);
        this.o=o?.status==='initial_percentage_options_ready'?o:null;this.g=g;this.forceUpdate();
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
        return {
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
