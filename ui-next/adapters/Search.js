// Search — board Search (+ SearchTablet). Exercises from the catalog,
// History from readHistory (finished workouts → Session), Settings and
// Screens from a fixed index of ui-next routes, and the board's offline help.
import {trainingTerms} from '../../rewrite-engine/training-terms.mjs';
import {Adapter} from '../board.js';
import {APP_INFO} from '../../rewrite-engine/app-info.mjs';
import {rankExercises} from '../models/discovery-trends.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {sessionTitle} from '../models/today.mjs';
import {regionOf} from '../../rewrite-engine/exercise-groups.mjs';

const SET=[['Units and rounding','Bar, plates and steps per gym','Gyms'],['Gyms and equipment','Plates, bars, machines','Gyms'],['Training schedule','Training days and calendar · phone reminders are separate','Schedule'],
    ['Backup and restore','Encrypted backup, CSV','Data'],['Auto Coach permissions','Volume, deload, exercises, phase','CoachManage'],['Theme','Palette · light, dark or follow system','Themes'],['Help and about','Report a problem, privacy policy, build number','About']];
const SCR=[['Plate calculator','Tools','Tools'],['1RM calculator','Tools','Tools'],['Program editor','Exercises, sets, reps, progression','Program'],['Injury journal','Pain reports and restrictions','Injuries'],['Strength standards','Strength scores and profile','StrengthStandards']];
const TERMS=trainingTerms().groups.flatMap(g=>g.terms).map(t=>[t.name+(t.short?' ('+t.short+')':''),t.what+' Example: '+t.example]);
const HELP=[['How does Auto Coach decide changes?','It compares the workouts you completed with what was planned: sets done, effort (RIR) against target, PRs and hard misses. Major program changes require review. Optional automatic minor adjustments are separately enabled and limited by your preferences.'],
    ['What happens when I skip a workout?','Skipped sets are recorded as omitted, not failed. They do not count as completed sets or evidence of achieved performance. Review the next scheduled session rather than doubling work automatically.'],
    ['Why is a weight marked “can’t be loaded”?','Every load is checked against the plates, bars and dumbbells in your active gym. Tap one of the two nearest weights to use it.'],
    ['What do direct and credited sets mean?','Direct sets train a muscle on purpose. Credited sets are partial work from other lifts, like front delts during bench press. Both count, but they are shown separately.'],
    ['Is my data stored anywhere else?','No. Everything stays on this device. Encrypted backups go wherever you save them.'],
    [APP_INFO.healthTitle,APP_INFO.health]];
const SYN={chest:'bench incline press',back:'row pulldown deadlift',legs:'squat deadlift lunge',quads:'squat',units:'units',kg:'units',plates:'plate',delts:'lateral raise',biceps:'curl',shoulders:'press lateral raise'};
const ab=n=>n.split(/[\s-]+/).filter(w=>/^[A-Za-z]/.test(w)).slice(0,2).map(w=>w[0].toUpperCase()).join('');

export class SearchAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={q:'',scope:ctx.params?.scope==='Help'?'Help':'All',help:-1};this.hist=null;}
    mount(){void this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:50})).then(h=>{this.hist=h?.status==='training_history_ready'?h:null;this.forceUpdate();});}
    renderVals(){
        const S=this.state,set=o=>this.setState(o),plan=this.screen.view?.plan;
        const chip=on=>({on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)'});
        const q=S.q.trim().toLowerCase(),terms=q?(q+' '+(SYN[q]??'')).split(/\s+/).filter(Boolean):[];
        const hit=s=>!q||terms.some(t=>s.toLowerCase().includes(t));
        const tints={Exercises:['var(--pc)','var(--opc)'],History:['var(--tc)','var(--otc)'],Settings:['var(--sch)','var(--os)'],Screens:['var(--sch)','var(--os)']};
        const custom=(this.screen.personalExerciseLibrary??[]).map(x=>x.entry).filter(Boolean);
        const ex=rankExercises([...custom,...EXERCISES],q).slice(0,5)
            .map(e=>({t:e.name,d:[...new Set(Object.keys(e.muscles??{}).map(m=>regionOf(e,m)))].slice(0,2).join(' · ').replace(/_/g,' '),ic:ab(e.name),href:'Exercises.dc.html?exerciseId='+encodeURIComponent(e.id)}));
        const hi=(this.hist?.workouts??[]).map(w=>{const ses=(plan?.id===w.planId?plan:null)?.weeks?.find(x=>x.id===w.weekId)?.sessions?.find(x=>x.dayId===w.dayId);
            const date=new Date(w.finishedAt).toLocaleDateString('en-US',{month:'short',day:'numeric'});const t=(ses?sessionTitle(ses):w.planName??this.hist?.historyPlans?.find(p=>p.id===w.planId)?.name??(w.freestyle?'Quick workout':'Workout'))+' · '+date;
            const prs=w.recapEvidence?.records?.groups?.length??0,sets=w.rows.filter(r=>r.kind==='working'&&r.status==='performed').length;
            return {t,d:(prs?prs+(prs===1?' PR · ':' PRs · '):'')+sets+' sets',ic:new Date(w.finishedAt).toLocaleDateString('en-US',{weekday:'short'}).slice(0,2),href:'Session.dc.html?workoutId='+encodeURIComponent(w.workoutId)};})
            .filter(x=>hit(x.t+' '+x.d)).slice(0,5);
        const st=SET.filter(x=>hit(x[0]+' '+x[1])).map(x=>({t:x[0],d:x[1],ic:ab(x[0]),href:x[2]+'.dc.html'}));
        const sc=SCR.filter(x=>hit(x[0]+' '+x[1])).map(x=>({t:x[0],d:x[1],ic:ab(x[0]),href:x[2]+'.dc.html'}));
        const all={Exercises:ex,History:hi,Settings:st,Screens:sc};
        const help=[...HELP,...TERMS].filter(h=>!q||terms.some(t=>(h[0]+' '+h[1]).toLowerCase().includes(t)));
        const showHelp=(S.scope==='All'||S.scope==='Help')&&help.length>0;
        const groups=S.scope==='Help'||!q?[]:Object.entries(all).filter(([g])=>S.scope==='All'||S.scope===g).map(([g,items])=>({t:g,items:items.map(x=>({...x,tint:tints[g][0],tfg:tints[g][1]}))})).filter(g=>g.items.length);
        return {q:S.q,hasQ:!!q,noQ:!q,search:e=>set({q:e.target.value}),clear:()=>set({q:''}),
            scopes:['All','Exercises','History','Settings','Help'].map(t=>({t,...chip(S.scope===t),pick:()=>set({scope:t})})),
            recent:[],none:!!q&&!groups.length&&!showHelp,groups,showHelp,
            help:help.map((h,i)=>({t:h[0],a:h[1],open:S.help===i,exp:S.help===i?'true':'false',rot:S.help===i?'rotate(180deg)':'none',line:'0',toggle:()=>set({help:S.help===i?-1:i})}))};
    }
}
