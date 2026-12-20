import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverCatalogAlternatives} from './exercise-alternatives.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

const source=EXERCISES.find(e=>e.id==='db_curl'),candidate=EXERCISES.find(e=>e.id==='cable_curl');
const catalog=[source,candidate];
const fixture=inventory=>({id:'travel',active:true,equipment:['cable'],stocks:[{id:'s',inventory}],
    movements:[{exerciseId:candidate.id,defaultId:'A',variants:[{id:'A',active:true,stockId:'s',attachments:['none'],defaultAttachmentId:'none'}]}]});
const discover=(gym,cat=catalog)=>discoverCatalogAlternatives({catalog:cat,exerciseId:source.id,gym});
test('portable discovery distinguishes deferred unknown units from executable stock and refuses ambiguous or invalid inventory',()=>{
    const grid={kind:'grid',unit:'kg',minimum:5,maximum:50,increment:5};
    const valid=fixture(grid);
    const before=structuredClone(valid);
    assert.equal(discover(valid).candidates[0].setup.requiresLoadConfirmation,false);
    for(const unit of ['kg',null]){
        const r=discover(fixture({kind:'deferred',unit,scope:'cable:travel',convention:'cable_stack'}));
        assert.equal(r.candidates.length,1);
        assert.deepEqual(r.candidates[0].setup,{gymId:'travel',equipmentInstanceId:'A',attachmentId:'none',unit,requiresLoadConfirmation:true});
        assert.equal(r.candidates[0].loadTransfer,'REVIEW_SEPARATELY');
        assert.equal(r.mayAutoApply,false);
    }
    for(const inventory of [{...grid,increment:0},{kind:'exact',unit:'kg',loads:[]},
        {kind:'deferred',unit:'kg',scope:'limit:machine'},{kind:'deferred',unit:'kg',scope:'cable:travel',increment:0}]){
        assert.deepEqual(discover(fixture(inventory)).candidates,[]);
    }
    const duplicate=structuredClone(valid);duplicate.stocks.push({...duplicate.stocks[0]});
    assert.equal(discover(duplicate).status,'catalog_alternatives_unavailable');
    const ambiguous=structuredClone(valid);ambiguous.movements[0].variants.push({...ambiguous.movements[0].variants[0]});
    assert.equal(discover(ambiguous).status,'catalog_alternatives_unavailable');
    assert.equal(discover(valid,[{...source,practicalReps:[15,5]},candidate]).status,'catalog_alternatives_unavailable');
    assert.deepEqual(discover(valid,[source,{...candidate,practicalReps:[15,5]}]).candidates,[]);
    assert.deepEqual(valid,before);
    console.log('M3E_PORTABLE_ALTERNATIVE_STOCK_AUTHORITY',JSON.stringify({known:true,deferredKnown:true,deferredUnknown:true,invalidRefused:4,ambiguousRefused:2,repsRefused:2,readOnly:true}));
});
