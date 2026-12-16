import test from 'node:test';
import assert from 'node:assert/strict';
import {openDefinitiveDraftStore,createDefinitiveDraftState,DEFINITIVE_DRAFT_KEY} from './definitive-draft-store.mjs';
const intent={state:{step:5,kind:1,goal:2,exp:2,days:5,len:75,split:'ulppl',mus:{chest:1,back:2},
    review:{approvalFingerprint:'never-persist-this',proposal:{secret:'not intent'}},msg:'temporary'},
    adv:{volumeApproach:'high_volume',automaticPairing:'ordered_sequence',directSessionCaps:{chest:8},equipment:'home'},
    lifts:{bench:{on:true,imp:'priority',n:2,variant:1},squat:{on:true,imp:'normal',n:1,variant:0}},
    equip:{source:'custom',key:'custom',label:'Picked by hand',list:['barbell','bench','rack','dumbbell']},
    blocks:[{phase:'hypertrophy_accumulation',weeks:5,deload:true},{phase:'strength_accumulation',weeks:4,deload:false}]};
test('definitive draft survives cold instance, exact scope and intent only; invalid data and stale authority refuse',()=>{
    const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
    let owned=true;
    const open=scope=>openDefinitiveDraftStore({scope,storage,guard:()=>owned});
    const a=createDefinitiveDraftState();assert.equal(a.configure(open('authority-a')),false);
    Object.assign(a.draft,structuredClone(intent));
    const raw=map.get(DEFINITIVE_DRAFT_KEY);
    assert.ok(raw);assert.ok(!raw.includes('never-persist-this'));assert.ok(!raw.includes('temporary'));
    const expected=structuredClone(intent);expected.state.review=null;expected.state.msg='';
    const b=createDefinitiveDraftState();assert.equal(b.configure(open('authority-a')),true);assert.deepEqual({...b.draft},expected);
    assert.equal(open('authority-b').read(),null);assert.equal(open('authority-b').write(null),true);assert.equal(map.get(DEFINITIVE_DRAFT_KEY),raw);
    for(const invalid of [{...expected,adv:{...expected.adv,unknown:true}},
        {...expected,state:{...expected.state,split:'unknown'}},{...expected,equip:{...expected.equip,list:['unknown']}},
        {...expected,lifts:{bench:{on:true,imp:'bad',n:2,variant:0}}}])
        assert.equal(open('authority-a').write(invalid),false);
    assert.equal(map.get(DEFINITIVE_DRAFT_KEY),raw);
    owned=false;b.draft.state={...b.draft.state,step:4};assert.equal(map.get(DEFINITIVE_DRAFT_KEY),raw);
    assert.equal(open('authority-a').read(),null);
    owned=true;b.reset();assert.equal(map.has(DEFINITIVE_DRAFT_KEY),false);
    assert.equal(b.draft.state,null);
    console.log('M3E_DEFINITIVE_DRAFT_INTENT',JSON.stringify({cold:true,exactScope:true,approvalExcluded:true,advanced:true,
        equipment:true,lifts:true,cycle:true,invalidRefused:true,staleAuthorityRefused:true,reset:true}));
});
