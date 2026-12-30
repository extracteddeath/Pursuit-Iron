// Run with node rewrite-engine/restricted-grid.mjs [shard index] [shard count].
// One JSON result per draft. A refused draft is never a passing program.
import {BUILDER_SPLITS} from './browser-builder-choices.mjs';
import {reviewBuilderRequest} from './builder-request.mjs';
import {createSharedEngine,createMemoryWorkspaceStore} from './shared-host.mjs';
import {auditFixedSwapWeek} from './plan-operations.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {auditProgram,CORE_RULES} from './program-audit.mjs';
import assert from 'node:assert/strict';
const shard=Number(process.argv[2]??0),count=Number(process.argv[3]??1);
assert.ok(Number.isInteger(shard)&&Number.isInteger(count)&&shard>=0&&shard<count);
const cases=[];
for(const [split,days,kind,goal,exp,len,equipment,mus] of [
['ulppl',5,2,2,2,75,'full',{}],['ulppl',5,1,2,2,75,'full',{chest:1,biceps:1,triceps:1,traps:1,forearms:1}],
['full_body',2,0,0,0,60,'dumbbell',{}],['full_body',3,1,0,1,60,'full',{}],
['ppl',3,0,0,2,75,'full',{biceps:1}],['upper_lower',4,1,2,1,90,'full',{}],
['ppl',3,0,0,1,45,'full',{}],['phul',4,1,2,2,90,'full',{}]
]){
 const draft={state:{split,days,kind,goal,exp,len,mus},adv:{equipment,rotate:kind===2,allowSupersets:false,allowBodyweight:false,barbellCap:1,volumeApproach:exp===2?'high_volume':'balanced'}};
 cases.push({draft,review:reviewBuilderRequest(draft),order:0});
}
let i=0;
for(const [n,{draft,review}] of cases.sort((a,b)=>a.order-b.order).entries()){
    if(n%count!==shard)continue;
    const {split,days,kind,goal,len}=draft.state;
    const log=fields=>console.log(JSON.stringify({split,days,kind,goal,len,...fields}));
    if(!review.normalized){log({status:'unsupported',reason:review.reason});continue;}
    try{
        const host=await createSharedEngine({today:'2026-12-30',newId:()=>'grid-'+(++i)});
        const r=JSON.parse(await host.call('createPlanFromDraft',JSON.stringify(draft)));
        if(!r.saved){log({status:'refused',reason:r.result?.reason??r.reason??r.error??r.result?.status,detail:r.result?.detail?.reason,message:r.result?.message?.slice(0,300)});process.exitCode=1;continue;}
        const plan=(await (await createMemoryWorkspaceStore(r.saved)).read()).plans[0];
        const expected=review.normalized.input.phases.flatMap(p=>Array(p.weeks).fill(p.phase));
        assert.deepEqual(plan.weeks.map(w=>w.phase),expected);
        let sessions=0,extras=0,max=0;
        for(const w of plan.weeks){
            const audit=auditFixedSwapWeek(w,EXERCISES);
            assert.equal(w.audit.status,'pass');
            assert.equal(audit?.status,'pass','re-audit week '+w.absoluteWeek);
            assert.equal(audit.workingSets,w.audit.workingSets);
            for(const d of audit.days){
                assert.ok(d.seconds<=len*60&&d.barbellVisits<=draft.adv.barbellCap);
                assert.equal(d.seconds,w.audit.days.find(x=>x.dayId===d.dayId).seconds);
                max=Math.max(d.seconds,max);sessions++;
            }
            for(const t of audit.ledgers)assert.ok(t.actual>=t.min&&t.actual<=t.max,t.id);
            for(const s of w.sessions)for(const e of s.exercises){
                assert.ok(!EXERCISES.find(q=>q.id===e.exerciseId)?.flags?.bodyweight);
                assert.ok(!s.executionGroups?.length);const p=e.prescription;
                if(p.builderExtension||p.optionalSingle){
                    assert.ok(!p.percentageProtocol&&!['peak','recovery','maintenance'].includes(w.phase));
                    extras++;
                }
            }
        }
        const audit=auditProgram(plan,EXERCISES);
        const rules=[...new Set(audit.violations.map(v=>v.rule))];
        const blockers=rules.filter(rule=>CORE_RULES.includes(rule)||rule==='CYCLE_PHASE_VOLUME_ORDER');
        log({status:blockers.length?'quality_review':'pass',weeks:expected.length,sessions,extras,max,rules,blockers,
            examples:rules.map(rule=>audit.violations.find(v=>v.rule===rule))});
        if(blockers.length)process.exitCode=1;
    }catch(e){log({status:'failed',reason:e.message.slice(0,200)});process.exitCode=1;}
}
