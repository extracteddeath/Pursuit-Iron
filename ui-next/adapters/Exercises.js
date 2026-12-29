// Exercises — boards Exercises / ExercisesTablet. The catalog (EXERCISES +
// the personal exercise library), favourites and setups from the screen,
// plan frequency from the selected week, e1RM and recent sessions from
// readHistory, machine variants from the gym registry. Favourite uses
// reviewProfileChange(type 'exercise_favorite') → acceptProfileChange.
// "Never suggest" is a plan preference (excludedExerciseIds) — see ENGINE-HANDOFF.
import {plainReason} from '../models/plain-reason.mjs';
import {createElement as h} from 'react';
import {Adapter} from '../board.js';
import {LiftExtras} from '../screens/lift-extras.js';
import {discoverCatalogAlternatives} from '../../rewrite-engine/exercise-alternatives.mjs';
import {readCompleteScopedHistory,discoveryScopeHistory} from '../models/discovery-trends.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {gearWord} from '../../rewrite-engine/gym-gear.mjs';
import {displayName} from '../../rewrite-engine/catalog-contract.mjs';
import {exerciseGroup,EXERCISE_GROUPS,regionOf} from '../../rewrite-engine/exercise-groups.mjs';
import {activeCount,discoveryGymContext,discoveryRecent,filterExerciseCatalog} from '../models/exercise-filters.mjs';

const words=s=>String(s??'').replace(/[_-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const abbr=n=>n.split(/[\s-]+/).filter(w=>/^[A-Za-z]/.test(w)).slice(0,2).map(w=>w[0].toUpperCase()).join('')||'EX';

export class ExercisesAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={f:'All',sel:ctx.params?.exerciseId?0:-1,selId:ctx.params?.exerciseId??null,q:ctx.params?.q??'',tab:0,variant:null};this.hist=null;this.gyms=null;}
    mount(){void this.load();}
    unmount(){this.loadGeneration=(this.loadGeneration??0)+1;}
    async load(){
        const generation=this.loadGeneration=(this.loadGeneration??0)+1;
        const current=()=>generation===this.loadGeneration;
        const [h,g]=await Promise.all([this.fetch(rev=>readCompleteScopedHistory((offset,limit)=>this.session.readHistory({workspaceRevision:rev,offset,limit,filter:{}}),{workspaceRevision:rev,filter:{},isCurrent:current})),this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev}))]);
        if(generation!==this.loadGeneration)return;
        this.hist=h?.status==='training_history_ready'?h:null;this.gyms=g?.status==='gym_registry_ready'?g:null;
        this.historyProjection=discoveryScopeHistory(this.hist,this.hist?.workspaceRevision);this.forceUpdate();
    }
    // Messages go to the app's snackbar (the Android layout has no inline one).
    snack(msg,undo){if(this.ctx.toast)this.ctx.toast(msg);else super.snack(msg,undo);}
    catalog(){
        const s=this.screen;
        const custom=(s.personalExerciseLibrary??[]).map(x=>x.entry).filter(Boolean);
        const base=EXERCISES.filter(e=>!custom.some(c=>c.id===e.id));
        return [...custom,...base];
    }
    renderVals(){
        const st=this.state,s=this.screen,v=s.view;
        const all=this.catalog();
        const favs=new Set((s.exerciseFavorites??[]).filter(f=>f.favorite!==false).map(f=>f.exerciseId));
        const today=new Set(v?.nextSession?.session?.exercises?.map(e=>e.exerciseId)??[]);
        const weekId=v?.nextSession?.weekId,week=v?.plan?.weeks?.find(w=>w.id===weekId)??v?.plan?.weeks?.[0];
        const freq=new Map();for(const ses of week?.sessions??[])for(const e of ses.exercises)freq.set(e.exerciseId,(freq.get(e.exerciseId)??0)+1);
        const history=this.hist?.workspaceRevision===s.workspaceRevision?this.hist:null;
        // Recent retains the same bounded 50-workout definition as Filters.
        const recent=discoveryRecent(history?{...history,workouts:history.workouts.slice(0,50)}:null,s.workspaceRevision);
        const scopes=history&&this.historyProjection?.status==='discovery_history_ready'?this.historyProjection.scopes:new Map();
        const scopeInfo=scopes,scopeSessions=new Map([...scopes].map(([k,x])=>[k,x.sessions]));
        const best=new Map(),latestScope=new Map();
        for(const [key,values] of scopeSessions){
            const {exerciseId}=scopeInfo.get(key),old=latestScope.get(exerciseId);
            if(!old||values[0].at>scopeSessions.get(old)[0].at)latestScope.set(exerciseId,key);
        }
        for(const [id,key] of latestScope){
            const ex=all.find(e=>e.id===id);
            if(ex?.flags?.bodyweight===false&&ex.equipment?.length&&!ex.equipment.includes('bands'))
                best.set(id,Math.max(0,...scopeSessions.get(key).map(x=>x.estimate??0)));
        }
        // Upper back, Lats and Lower back, never "Back" (shared with Android).
        const groupOf=e=>exerciseGroup(e)??'Other';
        const meta=e=>{const ms=Object.entries(e.muscles??{}).sort((a,b)=>(b[1].role==='primary')-(a[1].role==='primary')).slice(0,2).map(([m])=>words(regionOf(e,m)).toLowerCase());
            // The gear as a kind, as Android's library shows it (gym-gear.mjs), never its raw id.
            return [ms.join(' · '),gearWord(e)].filter(Boolean).join(' · ').replace(/^./,c=>c.toUpperCase());};
        const qq=st.q.trim().toLowerCase();
        const fl=[...(this.ctx.wide?['All','Today','Favorites']:['All','Recent','Favorites']),...EXERCISE_GROUPS];
        const {gym,here}=discoveryGymContext(this.gyms,s.workspaceRevision);
        const fctx={favs,recent,here};
        const nf=activeCount();
        const ranked=filterExerciseCatalog(all,qq,fctx),rank=new Map(ranked.map((e,i)=>[e.id,i]));
        const vis=ranked.filter(e=>st.f==='All'||(st.f==='Recent'?recent.has(e.id):st.f==='Today'?today.has(e.id):st.f==='Favorites'?favs.has(e.id):groupOf(e)===st.f))
            .sort((a,b)=>(qq?rank.get(a.id)-rank.get(b.id):0)||(today.has(b.id)-today.has(a.id))||(favs.has(b.id)-favs.has(a.id))||((freq.get(b.id)??0)-(freq.get(a.id)??0))||
                (here?(here.has(b.id)-here.has(a.id)):0)||a.name.localeCompare(b.name));
        const shown=vis.slice(0,80);
        const tints=['var(--pc)','var(--tc)','var(--sch)'];
        const selIdx=this.ctx.wide?(st.sel>=0?st.sel:0):st.sel;
        const selEx=st.selId?all.find(e=>e.id===st.selId):selIdx>=0?shown[selIdx]??shown[0]:shown[0];
        const gyms=this.gyms?.workspaceRevision===s.workspaceRevision?this.gyms.registry?.gyms??[]:[];
        const movement=gym?.movements?.find(m=>m.exerciseId===selEx?.id);
        const variants=(movement?.variants??[]).filter(x=>x.active);
        const curVar=variants.some(x=>x.id===st.variant)?st.variant:movement?.defaultId??null;
        // If the user chooses a setup, use only its most recent recorded unit and attachment.
        const matching=[...scopeInfo.entries()].filter(([,x])=>x.exerciseId===selEx?.id&&x.gymId===gym?.id&&x.equipmentInstanceId===curVar)
            .sort((a,b)=>scopeSessions.get(b[0])[0].at-scopeSessions.get(a[0])[0].at);
        const selectedKey=curVar?matching[0]?.[0]:latestScope.get(selEx?.id),selectedScope=scopeInfo.get(selectedKey);
        const unit=selectedScope?.unit??'—',selectedSessions=scopeSessions.get(selectedKey)??[];
        const external=selEx?.flags?.bodyweight===false&&selEx.equipment?.length&&!selEx.equipment.includes('bands');
        const selectedBest=external?Math.max(0,...selectedSessions.map(x=>x.estimate??0)):0;
        const selectedTop=Math.max(0,...selectedSessions.map(x=>x.heaviest??0));
        const setup=(s.exerciseSetups??[]).find(x=>x.exerciseId===selEx?.id)?.fields??[];
        const isFav=selEx&&favs.has(selEx.id);
        const favFlip=async id=>{if(!id)return;const on=favs.has(id);
            const prev=(this.screen.exerciseFavorites??[]).find(f=>f.exerciseId===id);
            const rv=await this.run(()=>this.session.reviewProfileChange({workspaceRevision:this.screen.workspaceRevision,type:'exercise_favorite',value:{exerciseId:id,favorite:!on},previousEventId:prev?.eventId??null}),{refresh:false});
            if(!/review/.test(rv?.status??'')){this.snack('Not changed · '+plainReason(rv?.reason??''));return;}
            const r=await this.run(()=>this.session.acceptProfileChange({fingerprint:rv.approvalFingerprint,accepted:true}));
            if(/unresolved|refus/.test(r?.status??''))this.snack('Not changed · '+plainReason(r?.reason??''));
            else this.snack(on?'Removed from favourites':'Added to favourites. Auto Coach never swaps favourites.');};
        const flipFav=()=>favFlip(selEx?.id);
        const sessions=selectedSessions.slice(0,6);
        const series=external?selectedSessions.slice().reverse().map(x=>x.estimate).filter(v=>v>0):[];
        const pts=(()=>{if(series.length<2)return [];const lo=Math.min(...series)*0.97,hi=Math.max(...series)*1.02;
            return series.map((x,i)=>(10+i*400/(series.length-1)).toFixed(1)+','+(10+(hi-x)/(hi-lo||1)*120).toFixed(1));})();
        const alternativeReview=selEx?discoverCatalogAlternatives({catalog:all,exerciseId:selEx.id,gym,
            excludedExerciseIds:v?.plan?.preferences?.excludedExerciseIds??[],allowBodyweight:v?.plan?.preferences?.allowBodyweight!==false}):null;
        const alts=(alternativeReview?.candidates??[]).slice(0,4).map(c=>({c,e:all.find(e=>e.id===c.exerciseId)}));
        const muscleChips=Object.entries(selEx?.muscles??{}).map(([m,c])=>({t:words(regionOf(selEx,m)),bg:c.role==='primary'?'var(--p)':'transparent',fg:c.role==='primary'?'var(--op)':'var(--os)',bd:c.role==='primary'?'none':'inset 0 0 0 1px var(--ov)'}));
        const sel=selEx?{n:displayName(selEx),m:meta(selEx),ab:abbr(selEx.name),e1:selectedBest?String(Math.round(selectedBest)):'—',top:selectedTop?String(selectedTop):'—',
            plan:freq.get(selEx.id)?freq.get(selEx.id)+'×/wk':'—',cues:'',mus:muscleChips.map(x=>[x.t,x.bg==='var(--p)'?1:0]),pin:setup.map(f=>[f.key,f.value])}:{};
        return {
            q:st.q,search:e=>this.setState({q:e.target.value,sel:-1,selId:null}),setQ:e=>this.setState({q:e.target.value,sel:0,selId:null}),
            searchPh:'Search '+all.length+' exercises',empty:vis.length===0,none:vis.length===0,
            // What the active gym can do, as Android's library says it (audit, Dec 29); a lift it can't do says so on its row.
            countTxt:qq?vis.length+(vis.length===1?' match':' matches'):here&&gym?all.filter(e=>here.has(e.id)).length+' of '+all.length+' available in '+gym.label:String(vis.length),
            filters:[{l:nf?'Filters · '+nf:'Filters',p:nf?'true':'false',r:nf?'12px':'999px',bg:nf?'var(--p)':'var(--sch)',fg:nf?'var(--op)':'var(--os)',pick:()=>this.ctx.go('ExerciseFilters')},
                ...fl.map(l=>({l,p:l===st.f?'true':'false',r:l===st.f?'12px':'999px',bg:l===st.f?'var(--p)':'var(--sch)',fg:l===st.f?'var(--op)':'var(--os)',pick:()=>this.setState({f:l,sel:-1,selId:null})}))],
            fl:[{t:nf?'Filters · '+nf:'Filters',on:nf?'true':'false',r:nf?'12px':'999px',bg:nf?'var(--p)':'var(--sch)',fg:nf?'var(--op)':'var(--os)',pick:()=>this.ctx.go('ExerciseFilters')},
                ...fl.map(t=>({t,on:t===st.f?'true':'false',r:t===st.f?'12px':'999px',bg:t===st.f?'var(--p)':'var(--sch)',fg:t===st.f?'var(--op)':'var(--os)',pick:()=>this.setState({f:t,sel:0,selId:null})}))],
            list:shown.map((e,i)=>({id:e.id,n:displayName(e),m:meta(e)+(here&&gym&&!here.has(e.id)?' · not in '+gym.label:''),ab:abbr(e.name),cat:groupOf(e),today:today.has(e.id),fav:favs.has(e.id),tint:tints[i%3],
                e1:best.get(e.id)?String(Math.round(best.get(e.id))):'',star:()=>void favFlip(e.id),open:()=>this.setState({sel:i,selId:e.id,variant:null,tab:0})})),
            selId:selEx?.id??null,snackMsg:st.snack?.msg??'',busy:this.busy,
            vis:shown.map((e,i)=>({n:displayName(e),m:meta(e)+(here&&gym&&!here.has(e.id)?' · not in '+gym.label:''),ab:abbr(e.name),today:today.has(e.id),e1:best.get(e.id)?Math.round(best.get(e.id))+' '+scopeInfo.get(latestScope.get(e.id)).unit:'—',tint:tints[i%3],
                cur:e.id===selEx?.id?'true':'false',bg:e.id===selEx?.id?'var(--pc)':'transparent',rad:e.id===selEx?.id?'20px':'16px',pick:()=>this.setState({sel:i,selId:e.id,tab:0,variant:null})})),
            sheet:st.sel>=0&&!!selEx,sel,d:sel,close:()=>this.setState({sel:-1,selId:null}),unit,
            setupHead:gym?'Setup at '+gym.label:'Setup',
            variants:variants.map(x=>{const on=x.id===curVar;return {t:x.id+' · '+x.label,on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',pick:()=>this.setState({variant:x.id})};}),
            setupTxt:(variants.length>1?'Each variant keeps its own history. ':'')+(setup.length?setup.map(f=>f.key+' '+f.value).join(' · '):movement?'Nothing pinned yet.':'Not set up at this gym yet.'),
            cuesOn:false,sessTxt:selectedSessions.length+' replayed session'+(selectedSessions.length===1?'':'s')+(selectedScope?' · '+selectedScope.unit+' · '+(selectedScope.attachmentId==='none'?'':selectedScope.attachmentId+' · ')+selectedScope.equipmentInstanceId:''),
            axis0:selectedSessions.length?new Date(selectedSessions.at(-1).at).toLocaleDateString('en-US',{month:'short',day:'numeric'}):'',
            axis1:selectedSessions.length?new Date(selectedSessions[0].at).toLocaleDateString('en-US',{month:'short',day:'numeric'}):'',
            availTxt:gyms.filter(g=>g.active&&g.movements?.some(m=>m.exerciseId===selEx?.id&&m.variants.some(v=>v.active))).map(g=>g.label).join(' · ')||'Not set up at any gym',favLbl:isFav?'Unfavourite':'Favorite',banLbl:'Never suggest',
            favOn:isFav?'true':'false',favFill:isFav?'currentColor':'none',favFg:isFav?'var(--p)':'var(--os)',flipFav:()=>void flipFav(),
            tabs:['Overview','History','Alternatives'].map((t,i)=>({t,on:st.tab===i?'true':'false',fg:st.tab===i?'var(--p)':'var(--osv)',op:st.tab===i?1:0,go:()=>this.setState({tab:i})})),
            extras:selEx?h(LiftExtras,{adapter:this,exerciseId:selEx.id}):null,
            tOver:st.tab===0,tHist:st.tab===1,tAlt:st.tab===2,
            gain:series.length>1?((series.at(-1)-series[0]>=0?'+':'−')+Math.abs(Math.round(series.at(-1)-series[0]))+' '+unit+' over '+series.length+' sessions'):'Not enough sessions yet',
            pts:pts.join(' '),area:pts.length?'M'+pts.join(' L')+' L410,135 L10,135 Z':'',
            dots:pts.map((p,i)=>{const [x,y]=p.split(',').map(Number),r=i===pts.length-1?5.5:3;return 'M'+(x-r)+' '+y+' a'+r+' '+r+' 0 1 0 '+2*r+' 0 a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0';}).join(' '),
            recs:[{v:selectedTop?String(selectedTop):'—',l:'Heaviest replayed'},{v:sel.e1,l:'Best replayed e1RM'},{v:(()=>{const b=external?selectedSessions.filter(x=>x.bestSet&&x.estimate===selectedBest)[0]?.bestSet:null;return b?b.load+'×'+b.reps:'—';})(),l:'Best set'}],
            pinChips:setup.length?setup.map(f=>f.key+' '+f.value).join(' · '):'Nothing pinned yet',
            mus:muscleChips,cues:[],
            hist:sessions.map(x=>({d:new Date(x.at).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}),e:external&&x.estimate?Math.round(x.estimate):'—',s:x.sets.map(a=>a.load+' '+a.unit+' × '+a.reps)})),
            alts:alts.map(({e,c})=>({n:displayName(e),m:meta(e)+' · Preserves source targets · Review before swap',
                s:c.setup?(c.setup.requiresLoadConfirmation?'Confirm loads':'Registered'):'Setup unverified',exerciseId:e.id})),
            deadOn:!!st.deadMsg,deadMsg:st.deadMsg??'',deadHide:()=>this.setState({deadMsg:''}),
            dead0:()=>this.ctx.go('ExerciseEditor',{name:st.q}),dead1:()=>selEx?.id?.startsWith('custom:')?this.ctx.go('ExerciseEditor',{exerciseId:selEx.id}):this.ctx.go('ExerciseEditor'),
            dead2:()=>{},dead3:()=>{},dead4:()=>selEx&&this.ctx.go('LiftDetail',{exerciseId:selEx.id}),dead5:()=>void flipFav(),
            dead6:()=>this.setState({deadMsg:'Never suggest is set per program in Program settings for now.'})
        };
    }
}
