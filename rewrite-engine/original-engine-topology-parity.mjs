// Audit-only comparison. Never import this module from the live rewrite.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {SUPPORTED_SPLIT_FAMILIES,splitSupportsTrainingDays} from '../modules/next-engine/topology.js';
import {AUTOMATIC_SPLIT_FREQUENCIES,automaticSplitIntents,automaticSplitMatches} from './automatic-topologies.mjs';
import {BUILDER_SPLITS,builderDays} from './browser-builder-choices.mjs';

const baseline='67c9649eeedab6e8d65bc219365061b60f61c1b6';
const topologyBlob='13141fc51530e0bf5fa53c96805fa92c7a30d3f0';
const bytes=readFileSync(new URL('../modules/next-engine/topology.js',import.meta.url));
const actualBlob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
assert.equal(actualBlob,topologyBlob,'Incumbent topology changed: explicitly re-audit against production 1111, never silently move the baseline.');
const counts=[2,3,4,5,6];
const repeat=(p,n)=>Array.from({length:n},(_,i)=>p[i%p.length]);
const original={
    full_body:Object.fromEntries(counts.map(n=>[n,repeat(['full'],n)])),
    upper_lower:{2:['upper','lower'],4:repeat(['upper','lower'],4),6:repeat(['upper','lower'],6)},
    ppl:{3:repeat(['push','pull','legs'],3),5:repeat(['push','pull','legs'],5),6:repeat(['push','pull','legs'],6)},
    ulppl:{5:['upper','lower','push','pull','legs']},
    pplul:{5:['push','pull','legs','upper','lower']},
    hybrid:{5:['upper','lower','push','pull','legs']},
    phat:{5:['upper','lower','back_day','legs','chest']},
    bro:{5:['chest','back_day','shoulders','legs','arms'],6:['chest','back_day','shoulders','legs','arms','legs']},
    glute_focus:{3:['glute','upper','glute'],4:['glute','upper','glute','upper'],5:['glute','upper','glute','upper','core_day']},
    torso_limbs:{4:['torso','limbs','torso','limbs'],5:['torso','limbs','torso','limbs','torso']},
    ppla:{4:['push','pull','legs','shoulders_arms'],5:['push','pull','legs','upper','shoulders_arms']},
    ula:{5:['upper','lower','upper','lower','arms']},
    arnold:{6:repeat(['chest_back','shoulders_arms','legs'],6)},
    full_body_patterns:Object.fromEntries(counts.map(n=>[n,repeat(['full'],n)])),
    phul:{4:['upper','lower','upper','lower']},
    five_three_one:{4:['press_focus','deadlift_focus','bench_focus','squat_focus']},
    academy_prep:{3:repeat(['strength_full'],3),4:['strength_full','strength_full','strength_full','full']},
    gzclp:{4:['squat_focus','bench_focus','deadlift_focus','press_focus']},
    rippler:{4:['squat_focus','bench_focus','deadlift_focus','press_focus']},
    jt:{4:['squat_focus','bench_focus','deadlift_focus','press_focus']},
    sbd_power:{3:['squat_focus','bench_focus','deadlift_focus'],4:['squat_focus','bench_focus','deadlift_focus','upper']},
    five31_beginner:{3:['squat_focus','bench_focus','deadlift_focus']},
    strength_fb:{3:repeat(['strength_full'],3)},
    texas:{3:repeat(['strength_full'],3)},
    upper_lower_alt:{3:['upper','lower','upper']}
};
const obligations={
    phat:'two power-biased sessions followed by three hypertrophy-biased sessions',
    phul:'distinct heavy and hypertrophy upper/lower roles; reuse accepted gallery method',
    full_body_patterns:'real movement-pattern rotation, not plain Full Body alias',
    five_three_one:'main-lift wave and valid actual basis',
    academy_prep:'three strength-full exposures and optional fourth full-body session',
    gzclp:'heavy/secondary/accessory tiers and earned stage transitions',
    rippler:'tiered changing intensity and phase/loading progression',
    jt:'tiered powerbuilding with higher-volume secondary work',
    sbd_power:'SBD lift-focus placement and wave policy',
    five31_beginner:'linked main/FSL exposures, actual basis and continuity',
    strength_fb:'full-body strength anchors and supported accessory volume',
    texas:'volume/recovery/intensity across the week, linked actual basis',
    upper_lower_alt:'original alternating method semantics; no silent weekly split changes'
};
const sorted=x=>[...x].sort();
assert.deepEqual(sorted(Object.keys(original)),sorted(SUPPORTED_SPLIT_FAMILIES.filter(s=>s!=='custom')));
assert.deepEqual(sorted(Object.keys(BUILDER_SPLITS)),sorted([...Object.keys(AUTOMATIC_SPLIT_FREQUENCIES),'custom']));
const results=[];
for(const family of Object.keys(original)){
    const expected=original[family];
    const originalCounts=counts.filter(n=>splitSupportsTrainingDays(family,n));
    assert.deepEqual(originalCounts,Object.keys(expected).map(Number),family+' original frequency snapshot differs');
    const rewriteCounts=BUILDER_SPLITS[family]??[];
    const missing=[],mismatched=[],matched=[];
    for(const n of originalCounts){
        const actual=automaticSplitIntents(family,n);
        if(!rewriteCounts.includes(n)){
            assert.equal(actual,null);
            assert.deepEqual(builderDays(family,n),[]);
            missing.push(n);continue;
        }
        if(JSON.stringify(actual)!==JSON.stringify(expected[n])){mismatched.push(n);continue;}
        assert.deepEqual(builderDays(family,n),expected[n].map((intent,i)=>({id:'d'+(i+1),intent})));
        assert.equal(automaticSplitMatches(family,expected[n]),true);
        assert.equal(automaticSplitMatches(family,['unknown',...expected[n].slice(1)]),false);
        matched.push(n);
    }
    const extensions=rewriteCounts.filter(n=>!originalCounts.includes(n));
    if(missing.length||mismatched.length)assert.ok(obligations[family],family+' has an unclassified original topology gap');
    results.push({family,originalCounts,rewriteCounts,matched,missing,mismatched,extensions,
        methodObligation:obligations[family]??null});
}
assert.deepEqual(counts.filter(n=>splitSupportsTrainingDays('custom',n)),[3,4,5,6]);
assert.deepEqual(BUILDER_SPLITS.custom,[3,4,5,6]);
for(const n of BUILDER_SPLITS.custom){
    assert.deepEqual(builderDays('custom',n),[],'Custom must not silently use an unreviewed automatic template');
    const authored=repeat(['lower','upper','full','push','pull','legs'],n);
    assert.deepEqual(builderDays('custom',n,authored),authored.map((intent,i)=>({id:'d'+(i+1),intent})));
}
const summary={baseline,topologyBlob,scope:'named family and original frequency/intent availability only; not lifecycle or method parity',
    originalNamed:results.length,exactNamed:results.filter(r=>!r.missing.length&&!r.mismatched.length).length,
    originalFrequencyCases:results.reduce((n,r)=>n+r.originalCounts.length,0),
    exactFrequencyCases:results.reduce((n,r)=>n+r.matched.length,0),
    missingFamilies:results.filter(r=>!r.rewriteCounts.length).map(r=>r.family),
    incompleteFamilies:results.filter(r=>r.missing.length||r.mismatched.length).map(r=>r.family),
    custom:{authored:true,lifecycleCertified:false},fullEngineParityCertified:false,results};
console.log('M3E_ORIGINAL_ENGINE_TOPOLOGY_PARITY '+JSON.stringify(summary));
if(process.argv.includes('--require-complete-topology')&&summary.incompleteFamilies.length){
    console.error('Original topology release gate withheld: '+summary.incompleteFamilies.join(', '));
    process.exitCode=1;
}
