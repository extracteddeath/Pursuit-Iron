import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {visitPrescription,realizePrescriptionRows} from './prescription-policy.mjs';
const find=id=>EXERCISES.find(e=>e.id===id);

test('phase and role govern legal reps, effort, rest and unresolved load',()=>{
    const bench=find('barbell_bench'),incline=find('incline_db_press');
    const hyper=visitPrescription(bench,'primary_strength','hypertrophy_accumulation',1,10);
    const peak=visitPrescription(bench,'primary_strength','peak',3,3);
    const secondary=visitPrescription(incline,'secondary_strength','peak',3,3);
    assert.deepEqual(hyper.reps,[5,6]);
    assert.deepEqual(peak.reps,[3,3]);
    assert.deepEqual(secondary.reps,[5,6]);
    assert.equal(peak.restSeconds,240);
    assert.equal(secondary.restSeconds,180);
    assert.equal(visitPrescription(incline,'primary_strength','peak'),null);
    assert.equal(peak.loadStatus,'calibration_or_verified_history_required');
    const curl=find('db_curl');
    const first=visitPrescription(curl,'hypertrophy_isolation','hypertrophy_accumulation',1,10);
    const last=visitPrescription(curl,'hypertrophy_isolation','hypertrophy_accumulation',10,10);
    assert.ok(first.rir>last.rir);
    assert.equal(visitPrescription(curl,'hypertrophy_isolation','recovery').rir,5);
});
test('independent realization rejects rest drift and missing selected role',()=>{
    const policy={days:[{id:'mon'}],visits:[
        {id:'bench',dayId:'mon',exerciseId:'barbell_bench',role:'primary_strength',
            restSeconds:240,activeSeconds:35,setupSeconds:405}
    ]};
    const rows=[{optionId:'bench',sets:3}];
    assert.equal(realizePrescriptionRows(policy,'peak',1,2,rows,EXERCISES).status,'prescribed_for_review');
    policy.visits[0].restSeconds=90;
    assert.equal(realizePrescriptionRows(policy,'peak',1,2,rows,EXERCISES).reason,'PRESCRIPTION_OR_TIME_MISMATCH');
    assert.equal(realizePrescriptionRows(policy,'peak',1,2,[{optionId:'unknown',sets:3}],EXERCISES).reason,'MISSING_ROLE_OR_ID');
});

test('ordinary automatic isolation accumulation avoids blanket failure without changing authored or recovery effort',()=>{
    const curl=find('db_curl'),compound=find('incline_db_press');
    for(const phase of ['hypertrophy_accumulation','mixed_accumulation']){
        for(const experience of ['novice','intermediate','advanced']){
            for(const volumeApproach of ['minimalist','balanced','high_volume']){
                const context={experience,volumeApproach};
                const p=visitPrescription(curl,'hypertrophy_isolation',phase,4,4,context);
                assert.equal(p.rir,experience==='novice'?2:1);
                assert.equal(p.restSeconds,90);
                assert.deepEqual(p.reps,visitPrescription(curl,'hypertrophy_isolation',phase,4,4).reps);
                assert.equal(p.effortAdjustment.reason,experience==='novice'?'NOVICE_ACCUMULATION':
                    volumeApproach==='high_volume'?'HIGH_VOLUME_ACCUMULATION':'ORDINARY_ISOLATION_ACCUMULATION');
                assert.equal(visitPrescription(compound,'hypertrophy_compound',phase,4,4,context).rir,
                    experience==='novice'?2:1);
                assert.equal(visitPrescription(curl,'hypertrophy_isolation','recovery',1,1,context).rir,5);
                assert.equal(visitPrescription(curl,'hypertrophy_isolation','peak',3,3,context).rir,4);
                assert.equal(visitPrescription(curl,'hypertrophy_isolation',phase,1,4,context).rir,2);
            }
        }
        assert.equal(visitPrescription(curl,'hypertrophy_isolation',phase,4,4).rir,0,
            'explicit no-context template behavior retained');
    }
});
