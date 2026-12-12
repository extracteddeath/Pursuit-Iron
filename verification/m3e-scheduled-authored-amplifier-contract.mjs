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

const provenanceMarker='M3E_ISSUED_AMPLIFIER_PROVENANCE';
const provenanceExpected={actual:true,workouts:21,allSources:true,validHistory:true,missingHeldRefused:true,
    structuralForgeryRefused:true,repairRefused:true,targetReceiptRepairAllowed:true,laterFeedbackAsOf:true,immutable:true};
const provenancePrefix='# '+provenanceMarker+' ';
const provenanceLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(line=>line.startsWith(provenancePrefix));
assert.equal(provenanceLines.length,1,provenanceMarker+' must be emitted exactly once');
assert.deepEqual(JSON.parse(provenanceLines[0].slice(provenancePrefix.length)),provenanceExpected,provenanceMarker+' exact evidence mismatch');
console.log(provenanceMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(provenanceExpected).length,workouts:provenanceExpected.workouts,exact:true}));

const backupMarker='M3E_ISSUED_AMPLIFIER_BACKUP_PROVENANCE';
const backupExpected={actual:true,workouts:7,validHistory:true,forgedHistoryRefused:true,forgedBackupRefused:true,
    encryptedVerified:true,safetyCopy:true,actualRestore:true,exactCollections:true,coldHistory:true,originalAsOf:true,immutable:true};
const backupPrefix='# '+backupMarker+' ';
const backupLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(line=>line.startsWith(backupPrefix));
assert.equal(backupLines.length,1,backupMarker+' must be emitted exactly once');
assert.deepEqual(JSON.parse(backupLines[0].slice(backupPrefix.length)),backupExpected,backupMarker+' exact evidence mismatch');
console.log(backupMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(backupExpected).length,workouts:backupExpected.workouts,exact:true}));

const progressMarker='M3E_AMPLIFIER_PROGRESS_AUTHORITY';
const progressExpected={actual:true,workouts:21,validProgress:true,forgedProgressRefused:true,missingHeldRefused:true,completionPreserved:true,exactActuals:true,immutablePredecessors:true};
const progressPrefix='# '+progressMarker+' ';
const progressLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(line=>line.startsWith(progressPrefix));
assert.equal(progressLines.length,1,progressMarker+' must be emitted exactly once');
assert.deepEqual(JSON.parse(progressLines[0].slice(progressPrefix.length)),progressExpected,progressMarker+' exact evidence mismatch');
console.log(progressMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(progressExpected).length,workouts:progressExpected.workouts,exact:true}));

const activeMarker='M3E_ACTIVE_AMPLIFIER_AUTHORITY';
const activeExpected={actual:true,sources:3,forgedColdRefused:true,missingHeldRefused:true,
    explicitStopAllowed:true,actualCompletionAllowed:true,noInventedActuals:true,immutablePredecessors:true,invalidProgressWithheld:true};
const activePrefix='# '+activeMarker+' ';
const activeLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(line=>line.startsWith(activePrefix));
assert.equal(activeLines.length,1,activeMarker+' must be emitted exactly once');
assert.deepEqual(JSON.parse(activeLines[0].slice(activePrefix.length)),activeExpected,activeMarker+' exact evidence mismatch');
console.log(activeMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(activeExpected).length,sources:activeExpected.sources,exact:true}));
