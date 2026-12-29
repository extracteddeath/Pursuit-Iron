import test from 'node:test';
import assert from 'node:assert/strict';
import {trainingTerms,trainingTerm,TERM_IDS} from './training-terms.mjs';
import {performanceMetrics} from './performance-records.mjs';

test('every term says what it means, gives an example and how the app uses it',()=>{
    const all=trainingTerms().groups.flatMap(g=>g.terms);
    assert.deepEqual(all.map(t=>t.id),[...TERM_IDS]);
    assert.equal(new Set(TERM_IDS).size,TERM_IDS.length);
    for(const t of all){
        for(const k of ['name','what','example','app'])assert.ok(t[k]?.length>10||k==='name'&&t[k],t.id+' '+k);
        assert.ok(t.source===null||t.source.label&&/^https:\/\//.test(t.source.url),t.id);
        assert.doesNotMatch(t.what+t.example+t.app,/[—–]/,t.id);
    }
    assert.equal(trainingTerm('nope'),null);
});
test('the worked examples match the engine',()=>{
    assert.match(trainingTerm('e1rm').example,/about 234 lb/);
    assert.equal(Math.round(performanceMetrics([{load:185,reps:8}]).estimated1RM/100),234);
});
