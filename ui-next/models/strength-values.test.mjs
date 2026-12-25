import test from 'node:test';
import assert from 'node:assert/strict';
import {standardSelections} from './strength-values.mjs';
import {projectStrengthStandards} from '../../rewrite-engine/strength-standards.mjs';

const at=1797943637526,record=value=>({estimated1RM:{value,workoutId:'w'+value,completedAt:at}});
const scope=id=>JSON.stringify([id,'gym','A','none','lb']);
const performance={status:'performance_review',records:{[scope('barbell_bench')]:record(22500),[scope('db_rdl')]:record(9000)}};
const me={bodyWeight:{value:180,unit:'lb'},reference:'male',age:30,displayUnit:'lb'};

test('logging a dumbbell lift keeps the strength score',()=>{
    const {choices}=projectStrengthStandards(performance,me);
    assert.equal(choices['db-rdl'][0].crossExerciseEstimate,true);
    const every=Object.fromEntries(Object.entries(choices).map(([id,rows])=>[id,rows[0].scope]));
    assert.equal(projectStrengthStandards(performance,{...me,selections:every}).status,'strength_standards_unresolved','the old selection lost the score');
    const st=projectStrengthStandards(performance,{...me,selections:standardSelections(choices)});
    assert.equal(st.status,'strength_standards_ready');assert.ok(st.overall>0);
    assert.deepEqual(st.selected.map(r=>r.identity.exerciseId),['barbell_bench']);
    assert.deepEqual(standardSelections(undefined),{});
});
