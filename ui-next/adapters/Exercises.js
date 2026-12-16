// Exercises — boards Exercises / ExercisesTablet. The catalog (EXERCISES +
// the personal exercise library), favourites and setups from the screen,
// plan frequency from the selected week, e1RM and recent sessions from
// readHistory, machine variants from the gym registry. Favourite uses
// reviewProfileChange(type 'exercise_favorite') → acceptProfileChange.
// "Never suggest" is a plan preference (excludedExerciseIds) — see ENGINE-HANDOFF.
import {Adapter} from '../board.js';
import {rankExercises,recordedRowScope,recordedScopeTrends} from '../models/discovery-trends.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {matches,activeCount} from '../models/exercise-filters.mjs';

const words=s=>String(s??'').replace(/[_-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const GROUP={chest:'Chest',back:'Back',lats:'Back',upper_back:'Back',traps:'Back',quads:'Legs',hamstrings:'Legs',glutes:'Legs',calves:'Legs',adductors:'Legs',abductors:'Legs',
    side_delts:'Shoulders',front_delts:'Shoulders',rear_delts:'Shoulders',biceps:'Arms',triceps:'Arms',forearms:'Arms',brachialis:'Arms',core:'Core'};
const e1=(w,r)=>r<=10&&w>0?(r===1?w:w*(30+r)/30):0;
const abbr=n=>n.split(/[\s-]+/).filter(w=>/^[A-Za-z]/.test(w)).slice(0,2).map(w=>w[0].toUpperCase()).join('')||'EX';

export class ExercisesAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={f:'All',sel:ctx.params?.exerciseId?0:-1,selId:ctx.params?.exerciseId??null,q:ctx.params?.q??'',tab:0,variant:null};this.hist=null;this.gyms=null;}
    mount(){void this.load();}
    async load(){
        const [h,g]=await Promise.all([this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:50})),this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev}))]);
        this.hist=h?.status==='training_history_ready'?h:null;this.gyms=g?.status==='gym_registry_ready'?g:null;this.forceUpdate();
    }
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
        const recent=[];for(const w of this.hist?.workouts??[])for(const r of w.rows)if(!recent.includes(r.identity.exerciseId))recent.push(r.identity.exerciseId);
        const best=new Map(),top=new Map(),sess=new Map();
        for(const w of this.hist?.workouts??[]){const per=new Map();
            for(const r of w.rows){if(r.kind!=='working'||r.status!=='performed'||!r.actual)continue;const id=r.identity.exerciseId;
                best.set(id,Math.max(best.get(id)??0,e1(r.actual.load,r.actual.reps)));top.set(id,Math.max(top.get(id)??0,r.actual.load));
                if(!per.has(id))per.set(id,[]);per.get(id).push(r.actual);}
            for(const [id,sets] of per){if(!sess.has(id))sess.set(id,[]);sess.get(id).push({at:w.finishedAt,sets});}}
        const groupOf=e=>{const p=Object.entries(e.muscles??{}).find(([,c])=>c.role==='primary');return GROUP[p?.[0]]??'Other';};
        const meta=e=>{const ms=Object.entries(e.muscles??{}).sort((a,b)=>(b[1].role==='primary')-(a[1].role==='primary')).slice(0,2).map(([m])=>words(m).toLowerCase());
            const eq=(e.equipment??[]).filter(x=>!['bench','rack'].includes(x))[0];return [ms.join(' · '),eq?(/^machine/.test(eq)?'Machine':/^cable/.test(eq)?'Cable':words(eq)):'Bodyweight'].filter(Boolean).join(' · ').replace(/^./,c=>c.toUpperCase());};
        const qq=st.q.trim().toLowerCase();
        const fl=this.ctx.wide?['All','Today','Favorites','Chest','Back','Legs','Shoulders','Arms']:['All','Recent','Favorites','Chest','Back','Legs','Shoulders','Arms'];
        const fctx={favs,recent:new Set(recent),here:null};
        {const gs=this.gyms?.registry?.gyms??[],g0=gs.find(g=>g.active)??gs[0];if(g0)fctx.here=new Set(g0.movements?.map(m=>m.exerciseId));}
        const nf=activeCount();
        const ranked=rankExercises(all,qq),rank=new Map(ranked.map((e,i)=>[e.id,i]));
        const vis=ranked.filter(e=>(!nf||matches(e,fctx))&&(st.f==='All'||(st.f==='Recent'?recent.includes(e.id):st.f==='Today'?today.has(e.id):st.f==='Favorites'?favs.has(e.id):groupOf(e)===st.f)) )
            .sort((a,b)=>(qq?rank.get(a.id)-rank.get(b.id):0)||(today.has(b.id)-today.has(a.id))||(favs.has(b.id)-favs.has(a.id))||((freq.get(b.id)??0)-(freq.get(a.id)??0))||a.name.localeCompare(b.name));
        const shown=vis.slice(0,80);
        const tints=['var(--pc)','var(--tc)','var(--sch)'];
        const selIdx=this.ctx.wide?(st.sel>=0?st.sel:0):st.sel;
        const selEx=st.selId?all.find(e=>e.id===st.selId):selIdx>=0?shown[selIdx]??shown[0]:shown[0];
        const unit=this.hist?.workouts?.[0]?.rows?.[0]?.actual?.unit??'lb';
        const gyms=this.gyms?.registry?.gyms??[];
        const gym=gyms.find(g=>g.active)??gyms[0];
        const movement=gym?.movements?.find(m=>m.exerciseId===selEx?.id);
        const variants=(movement?.variants??[]).filter(x=>x.active);
        const curVar=st.variant??movement?.defaultId??variants[0]?.id;
        const setup=(s.exerciseSetups??[]).find(x=>x.exerciseId===selEx?.id)?.fields??[];
        const isFav=selEx&&favs.has(selEx.id);
        const flipFav=async()=>{if(!selEx)return;
            const prev=(s.exerciseFavorites??[]).find(f=>f.exerciseId===selEx.id);
            const rv=await this.run(()=>this.session.reviewProfileChange({workspaceRevision:this.screen.workspaceRevision,type:'exercise_favorite',value:{exerciseId:selEx.id,favorite:!isFav},previousEventId:prev?.eventId??null}),{refresh:false});
            if(!/review/.test(rv?.status??'')){this.snack('Not changed · '+String(rv?.reason??'').toLowerCase().replace(/_/g,' '));return;}
            const r=await this.run(()=>this.session.acceptProfileChange({fingerprint:rv.approvalFingerprint,accepted:true}));
            if(/unresolved|refus/.test(r?.status??''))this.snack('Not changed · '+String(r?.reason??'').toLowerCase().replace(/_/g,' '));
            else this.snack(isFav?'Removed from favourites':'Added to favourites. Auto Coach never swaps favourites.');};
        const sessions=(sess.get(selEx?.id)??[]).slice(0,6);
        const series=(sess.get(selEx?.id)??[]).slice().reverse().map(x=>Math.max(...x.sets.map(a=>e1(a.load,a.reps))));
        const pts=(()=>{if(series.length<2)return [];const lo=Math.min(...series)*0.97,hi=Math.max(...series)*1.02;
            return series.map((x,i)=>(10+i*400/(series.length-1)).toFixed(1)+','+(10+(hi-x)/(hi-lo||1)*120).toFixed(1));})();
        const alts=selEx?EXERCISES.filter(e=>e.id!==selEx.id&&(e.movementFamily===selEx.movementFamily||groupOf(e)===groupOf(selEx)))
            .map(e=>{const shared=Object.keys(e.muscles??{}).filter(m=>selEx.muscles?.[m]).length,tot=new Set([...Object.keys(e.muscles??{}),...Object.keys(selEx.muscles??{})]).size;
                return {e,score:(e.movementFamily===selEx.movementFamily?0.5:0)+0.5*shared/Math.max(1,tot)};})
            .sort((a,b)=>b.score-a.score).slice(0,4):[];
        const muscleChips=Object.entries(selEx?.muscles??{}).map(([m,c])=>({t:words(m),bg:c.role==='primary'?'var(--p)':'transparent',fg:c.role==='primary'?'var(--op)':'var(--os)',bd:c.role==='primary'?'none':'inset 0 0 0 1px var(--ov)'}));
        const sel=selEx?{n:selEx.name,m:meta(selEx),ab:abbr(selEx.name),e1:best.get(selEx.id)?String(Math.round(best.get(selEx.id))):'—',top:top.get(selEx.id)?String(top.get(selEx.id)):'—',
            plan:freq.get(selEx.id)?freq.get(selEx.id)+'×/wk':'—',cues:'',mus:muscleChips.map(x=>[x.t,x.bg==='var(--p)'?1:0]),pin:setup.map(f=>[f.key,f.value])}:{};
        return {
            q:st.q,search:e=>this.setState({q:e.target.value,sel:-1,selId:null}),setQ:e=>this.setState({q:e.target.value,sel:0,selId:null}),
            searchPh:'Search '+all.length+' exercises',empty:vis.length===0,none:vis.length===0,
            countTxt:qq?vis.length+(vis.length===1?' match':' matches'):vis.length+(gym?' · '+gym.label:''),
            filters:[{l:nf?'Filters · '+nf:'Filters',p:nf?'true':'false',r:nf?'12px':'999px',bg:nf?'var(--p)':'var(--sch)',fg:nf?'var(--op)':'var(--os)',pick:()=>this.ctx.go('ExerciseFilters')},
                ...fl.map(l=>({l,p:l===st.f?'true':'false',r:l===st.f?'12px':'999px',bg:l===st.f?'var(--p)':'var(--sch)',fg:l===st.f?'var(--op)':'var(--os)',pick:()=>this.setState({f:l,sel:-1,selId:null})}))],
            fl:[{t:nf?'Filters · '+nf:'Filters',on:nf?'true':'false',r:nf?'12px':'999px',bg:nf?'var(--p)':'var(--sch)',fg:nf?'var(--op)':'var(--os)',pick:()=>this.ctx.go('ExerciseFilters')},
                ...fl.map(t=>({t,on:t===st.f?'true':'false',r:t===st.f?'12px':'999px',bg:t===st.f?'var(--p)':'var(--sch)',fg:t===st.f?'var(--op)':'var(--os)',pick:()=>this.setState({f:t,sel:0,selId:null})}))],
            list:shown.map((e,i)=>({n:e.name,m:meta(e),ab:abbr(e.name),today:today.has(e.id),fav:favs.has(e.id),tint:tints[i%3],open:()=>this.setState({sel:i,selId:e.id,variant:null})})),
            vis:shown.map((e,i)=>({n:e.name,m:meta(e),ab:abbr(e.name),today:today.has(e.id),e1:best.get(e.id)?Math.round(best.get(e.id)):'—',tint:tints[i%3],
                cur:e.id===selEx?.id?'true':'false',bg:e.id===selEx?.id?'var(--pc)':'transparent',rad:e.id===selEx?.id?'20px':'16px',pick:()=>this.setState({sel:i,selId:e.id,tab:0,variant:null})})),
            sheet:st.sel>=0,sel,d:sel,close:()=>this.setState({sel:-1,selId:null}),unit,
            setupHead:gym?'Setup at '+gym.label:'Setup',
            variants:variants.map(x=>{const on=x.id===curVar;return {t:x.id+' · '+x.label,on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',pick:()=>this.setState({variant:x.id})};}),
            setupTxt:(variants.length>1?'Each variant keeps its own history. ':'')+(setup.length?setup.map(f=>f.key+' '+f.value).join(' · '):movement?'Nothing pinned yet.':'Not set up at this gym yet.'),
            cuesOn:false,sessTxt:series.length+' session'+(series.length===1?'':'s'),
            axis0:(sess.get(selEx?.id)??[]).length?new Date((sess.get(selEx.id)).at(-1).at).toLocaleDateString('en-US',{month:'short',day:'numeric'}):'',
            axis1:(sess.get(selEx?.id)??[]).length?new Date(sess.get(selEx.id)[0].at).toLocaleDateString('en-US',{month:'short',day:'numeric'}):'',
            availTxt:gyms.filter(g=>g.movements?.some(m=>m.exerciseId===selEx?.id)).map(g=>g.label).join(' · ')||'Not set up at any gym',favLbl:isFav?'Unfavourite':'Favorite',banLbl:'Never suggest',
            favOn:isFav?'true':'false',favFill:isFav?'currentColor':'none',favFg:isFav?'var(--p)':'var(--os)',flipFav:()=>void flipFav(),
            tabs:['Overview','History','Alternatives'].map((t,i)=>({t,on:st.tab===i?'true':'false',fg:st.tab===i?'var(--p)':'var(--osv)',op:st.tab===i?1:0,go:()=>this.setState({tab:i})})),
            tOver:st.tab===0,tHist:st.tab===1,tAlt:st.tab===2,
            gain:series.length>1?((series.at(-1)-series[0]>=0?'+':'−')+Math.abs(Math.round(series.at(-1)-series[0]))+' '+unit+' over '+series.length+' sessions'):'Not enough sessions yet',
            pts:pts.join(' '),area:pts.length?'M'+pts.join(' L')+' L410,135 L10,135 Z':'',
            dots:pts.map((p,i)=>{const [x,y]=p.split(',').map(Number),r=i===pts.length-1?5.5:3;return 'M'+(x-r)+' '+y+' a'+r+' '+r+' 0 1 0 '+2*r+' 0 a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0';}).join(' '),
            recs:[{v:top.get(selEx?.id)?String(top.get(selEx.id)):'—',l:'Heaviest'},{v:sel.e1,l:'Best e1RM'},{v:(()=>{let b=null,bv=0;for(const x of sessions)for(const a of x.sets){const v2=e1(a.load,a.reps);if(v2>bv){bv=v2;b=a;}}return b?b.load+'×'+b.reps:'—';})(),l:'Best set'}],
            pinChips:setup.length?setup.map(f=>f.key+' '+f.value).join(' · '):'Nothing pinned yet',
            mus:muscleChips,cues:[],
            hist:sessions.map(x=>({d:new Date(x.at).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}),e:Math.round(Math.max(...x.sets.map(a=>e1(a.load,a.reps)))),s:x.sets.map(a=>a.load+' × '+a.reps)})),
            alts:alts.map(({e,score})=>({n:e.name,m:meta(e),s:Math.round(score*100)+'%'})),
            deadOn:!!st.deadMsg,deadMsg:st.deadMsg??'',deadHide:()=>this.setState({deadMsg:''}),
            dead0:()=>this.ctx.go('ExerciseEditor',{name:st.q}),dead1:()=>selEx?.id?.startsWith('custom:')?this.ctx.go('ExerciseEditor',{exerciseId:selEx.id}):this.ctx.go('ExerciseEditor'),
            dead2:()=>{},dead3:()=>{},dead4:()=>selEx&&this.ctx.go('LiftDetail',{exerciseId:selEx.id}),dead5:()=>void flipFav(),
            dead6:()=>this.setState({deadMsg:'Never suggest is set per program in Program settings for now.'})
        };
    }
}
