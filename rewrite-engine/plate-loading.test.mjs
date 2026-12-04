import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveLoadInventory,reviewPlateLoading,loadAtOrBelow,nextLoadAbove} from './load-inventory.mjs';

test('plate calculator shares exact stock with progression, returns optimal symmetric layout and never silently rounds up',()=>{
    for(const unit of ['lb','kg'])for(const kind of ['barbell','smith']){
        const stock={kind,unit,barWeight:kind==='smith'?0:35,
            platePairs:[{weight:2.5,pairs:2},{weight:5,pairs:2},{weight:10,pairs:1},{weight:25,pairs:1}]};
        const before=structuredClone(stock),solutions=new Map();
        // Independent exhaustive enumeration of physical combinations.
        for(let a=0;a<=2;a++)for(let b=0;b<=2;b++)for(let c=0;c<=1;c++)for(let d=0;d<=1;d++){
            const load=100*(stock.barWeight+5*a+10*b+20*c+50*d),counts=[d,c,b,a];
            const x={count:a+b+c+d,counts},old=solutions.get(load);
            if(!old||x.count<old.count||(x.count===old.count&&counts.join('')>old.counts.join('')))solutions.set(load,x);
        }
        const loads=[...solutions.keys()].sort((a,b)=>a-b);
        assert.deepEqual(resolveLoadInventory(stock).loads,loads);
        for(let t=0;t<=150;t+=2.5){
            const r=reviewPlateLoading(stock,t),lower=loadAtOrBelow(loads,t*100),higher=nextLoadAbove(loads,t*100);
            assert.equal(r.status,'plate_loading_review');
            assert.equal(r.exact,lower===t*100);
            for(const [option,expected] of [[r.atOrBelow,lower],[r.nextAbove,higher]]){
                if(expected===null){assert.equal(option,null);continue;}
                assert.equal(option.total,expected/100);
                assert.equal(option.totalPlates,solutions.get(expected).count*2);
                assert.deepEqual([25,10,5,2.5].map(w=>option.perSide.find(p=>p.weight===w)?.count??0),solutions.get(expected).counts);
                assert.equal(stock.barWeight+2*option.perSide.reduce((n,p)=>n+p.weight*p.count,0),option.total);
            }
            assert.equal(r.mayAutoApply,false);
            assert.deepEqual(reviewPlateLoading({...stock,platePairs:[...stock.platePairs].reverse()},t),r);
        }
        assert.deepEqual(stock,before);
    }
    assert.equal(reviewPlateLoading({kind:'barbell',unit:'lb',barWeight:0,platePairs:[]},50).reason,'INVALID_BAR_INVENTORY');
    assert.equal(reviewPlateLoading({kind:'smith',unit:'lb',barWeight:0,platePairs:[]},50).atOrBelow.total,0);
    assert.equal(reviewPlateLoading({kind:'barbell',unit:'lb',barWeight:45,platePairs:[]},30).atOrBelow,null);
    assert.equal(reviewPlateLoading({kind:'barbell',unit:'lb',barWeight:45,platePairs:[]},-1).reason,'INVALID_TARGET_LOAD');
    assert.equal(reviewPlateLoading({kind:'grid',unit:'lb',minimum:5,maximum:30,increment:5},20).reason,'PLATE_INVENTORY_REQUIRED');
});
