import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const marker='M3E_SCHEDULED_AUTHORED_AMPLIFIER_REENTRY';
const expected={actual:true,sources:['automatic','authored','manual'],workouts:21,exactAdverseOrigin:true,exactReview:true,
    stoppedRetained:true,noInventedActual:true,twoFreshHeld:true,completedRetrialClears:true,immutablePrescriptions:true,
    immutableReceipts:true,coldReplay:true,terminalCalendar:true};
const prefix='# '+marker+' ';
const lines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(line=>line.startsWith(prefix));
assert.equal(lines.length,1,marker+' must be emitted exactly once');
assert.deepEqual(JSON.parse(lines[0].slice(prefix.length)),expected,marker+' exact evidence mismatch');
console.log(marker+'_CONTRACT',JSON.stringify({fields:Object.keys(expected).length,workouts:expected.workouts,exact:true}));
