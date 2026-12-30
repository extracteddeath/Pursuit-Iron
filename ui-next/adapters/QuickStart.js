// Quick workout (Freestyle) — board QuickStart (spec board; state from use):
//   s0 choose: empty workout or a saved routine (readFreestyleDashboard)
//   s1 build:  add exercises from the dashboard's options (your gym's
//              registered movements with exact stock) — 3 × 10 at RIR 2 with
//              the weight unset (entered while lifting)
// Start = reviewFreestyleStart({choices} or {routineId}) → engine review →
// second tap → acceptFreestyleStart({review, accepted}) → the logger.
// One gym per workout (engine rule): the first pick fixes the gym.
import {plainReason} from '../models/plain-reason.mjs';
import {Adapter} from '../board.js';

const words=plainReason;

export class QuickStartAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={s:0,dash:null,picked:[],adding:false,q:'',review:null,routine:null,toast:''};}
    mount(){void this.load();}
    async load(){
        const r=await this.fetch(rev=>this.session.readFreestyleDashboard({workspaceRevision:rev}));
        this.setState({dash:r?.status==='freestyle_routines_ready'?r:null,toast:r?.status==='freestyle_routines_ready'?'':'Quick workouts unavailable · '+words(r?.reason)});
    }
    async start(){
        const S=this.state;
        if(S.review){
            const r=await this.run(()=>this.session.acceptFreestyleStart({review:S.review,accepted:true}));
            if(r?.status==='training_ready'||r?.status==='training_screen_ready'){this.ctx.go('Workout');return;}
            this.setState({review:null,toast:'Didn’t start · '+words(r?.reason)});return;
        }
        const args=S.routine?{routineId:S.routine.routineId}:{choices:S.picked.map(p=>({exerciseId:p.o.exerciseId,gymId:p.o.gymId,equipmentInstanceId:p.o.equipmentInstanceId,
            attachmentId:p.o.attachmentId,targets:Array.from({length:p.sets},()=>({load:null,reps:p.reps,rir:2,restSeconds:90,unit:p.o.unit}))}))};
        const r=await this.run(()=>this.session.reviewFreestyleStart({workspaceRevision:this.screen.workspaceRevision,...args}),{refresh:false});
        if(r?.status!=='freestyle_issuance_review'){this.setState({toast:'Can’t start · '+words(r?.reason??r?.status)});return;}
        const sets=(r.rows??[]).filter(x=>x.kind==='working').length||S.picked.reduce((t,p)=>t+p.sets,0);
        this.setState({review:r,toast:'Start a quick workout with '+sets+' working sets? It doesn’t change your program. Tap Start again to begin.'});
    }
    renderVals(){
        const S=this.state,set=o=>this.setState({...o,review:null});
        const opts=(S.dash?.options??[]).filter(o=>o.loads?.some(n=>n>0));
        const gym=S.picked[0]?.o.gymId;
        const q=S.q.trim().toLowerCase();
        const avail=opts.filter(o=>(!gym||o.gymId===gym)&&!S.picked.some(p=>p.o.exerciseId===o.exerciseId&&p.o.equipmentInstanceId===o.equipmentInstanceId)&&
            (!q||o.name.toLowerCase().includes(q))).slice(0,30);
        const routines=(S.dash?.routines??[]).map(r=>({n:r.name,d:'Routine · '+(r.exercises?.length??r.slots?.length??r.choices?.length??0)+' lifts',
            go:()=>this.setState({s:1,routine:r,picked:[],review:null})}));
        const ready=S.routine||S.picked.length>0;
        return {
            st:{s0:S.s===0,s1:S.s===1,s2:false,s3:false},stl:[],
            a:{b0:()=>this.setState({s:1,routine:null,adding:true,review:null})},
            routines,
            // Today promises lifts or a routine: say where routines come from until one is saved (Haiden's audit, Dec 29).
            emptySub:routines.length?'Choose lifts and start':'Choose lifts and start. Save it as a routine when you finish, and it shows here.',
            gymSub:S.routine?S.routine.name+' · saved routine':(S.picked[0]?.o.gymLabel??'Your gym')+' · '+S.picked.length+' exercise'+(S.picked.length===1?'':'s'),
            addTitle:S.routine?'Starts from your saved routine':S.picked.length?'Add more or start':'Add your first exercise',
            addLbl:S.adding?'Done adding':'Add exercise',toggleAdd:()=>this.setState({adding:!S.adding}),
            picked:S.picked.map((p,i)=>({n:p.o.name,d:p.sets+' × '+p.reps+' · RIR 2 · weight as you go',
                edit:()=>set({picked:S.picked.map((x,j)=>j===i?{...x,sets:x.sets%5+1}:x)}),
                remove:()=>set({picked:S.picked.filter((_,j)=>j!==i)})})),
            adding:S.adding&&!S.routine,q:S.q,setQ:e=>this.setState({q:e.target.value}),
            options:avail.map(o=>({n:o.name,d:o.gymLabel+(o.equipmentLabel?' · '+o.equipmentLabel:''),add:()=>set({picked:[...S.picked,{o,sets:3,reps:10}]})})),
            startOn:S.s===1&&ready,startLbl:S.review?'Start now':'Start',start:()=>void this.start(),
            toastOn:!!S.toast,toast:S.toast,hideToast:()=>this.setState({toast:''})
        };
    }
}
