// Exercise filters — board ExerciseFilters (spec board; Filters / None states).
// Edits the shared in-memory filters (models/exercise-filters.mjs) with a live
// result count; "Show N results" returns to Exercises, which applies them.
// Movement chips list only families present among the current muscle/equipment
// matches. "Never suggest" isn't offered: the engine has no exclusion list yet
// (ENGINE-HANDOFF).
import {Adapter} from '../board.js';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {filters,MUSCLES,EQUIP,matches,activeCount,clearFilters,words} from '../models/exercise-filters.mjs';

export class ExerciseFiltersAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={q:'',n:0};this.gyms=null;this.recent=new Set();}
    mount(){void this.load();}
    async load(){
        const [h,g]=await Promise.all([this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:50})),this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev}))]);
        for(const w of h?.workouts??[])for(const r of w.rows)this.recent.add(r.identity?.exerciseId);
        this.gyms=g?.status==='gym_registry_ready'?g:null;this.forceUpdate();
    }
    catalog(){const s=this.screen,custom=(s.personalExerciseLibrary??[]).map(x=>x.entry).filter(Boolean);return [...custom,...EXERCISES.filter(e=>!custom.some(c=>c.id===e.id))];}
    renderVals(){
        const S=this.state,s=this.screen,all=this.catalog();
        const gyms=this.gyms?.registry?.gyms??[],gym=gyms.find(g=>g.active)??gyms[0];
        const here=gym?new Set(gym.movements?.map(m=>m.exerciseId)):null;
        const ctx={favs:new Set((s.exerciseFavorites??[]).filter(f=>f.favorite!==false).map(f=>f.exerciseId)),recent:this.recent,here};
        const q=S.q.trim().toLowerCase();
        const hit=all.filter(e=>matches(e,ctx)&&(!q||e.name.toLowerCase().includes(q)));
        const flip=(k,v)=>()=>{const a=filters[k];filters[k]=a.includes(v)?a.filter(x=>x!==v):[...a,v];this.setState({n:S.n+1});};
        const tog=k=>()=>{filters[k]=!filters[k];this.setState({n:S.n+1});};
        const chip=(t,on,pick)=>({t:(on?'✓ ':'')+t,on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',pick});
        const base=all.filter(e=>matches(e,ctx,{...filters,moves:[]}));
        const fams=[...new Set(base.map(e=>e.movementFamily).filter(Boolean))].sort();
        const moves=[...new Set([...filters.moves,...fams])].slice(0,14);
        const none=hit.length===0;
        return {
            st:{s0:true,s1:false,s2:none},stl:[],
            title:'Find an exercise',sub:all.length+' exercises'+(gym?' · '+gym.label:''),
            q:S.q,setQ:e=>this.setState({q:e.target.value}),
            groups:[
                {t:'Muscle',chips:MUSCLES.map(([k,t])=>chip(t,filters.muscles.includes(k),flip('muscles',k)))},
                {t:'Equipment',chips:[...(here?[chip('Available here',filters.here,tog('here'))]:[]),...EQUIP.map(([k,t])=>chip(t,filters.equip.includes(k),flip('equip',k)))]},
                {t:'Movement',chips:moves.map(m=>chip(words(m),filters.moves.includes(m),flip('moves',m)))},
                {t:'Show',chips:[chip('Favourites',filters.favs,tog('favs')),chip('Recent',filters.recent,tog('recent'))]}],
            showT:'Show '+hit.length+(hit.length===1?' result':' results'),
            show:()=>this.ctx.go('Exercises',{q:S.q}),
            noneT:'Nothing'+(q?' for “'+S.q+'”':'')+' with '+activeCount()+(activeCount()===1?' filter.':' filters.'),
            clear:()=>{clearFilters();this.setState({q:'',n:S.n+1});},
            a:{b0:()=>this.ctx.go('Exercises',{q:S.q}),b1:()=>{clearFilters();this.setState({q:'',n:S.n+1});}}
        };
    }
}
