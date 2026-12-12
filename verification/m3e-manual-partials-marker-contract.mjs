import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Require evidence from the actual scheduled lineage test, not just a
// successful test process or a matching substring. Extra, missing, duplicate
// or changed evidence must fail the batch before mounted acceptance.
const log=readFileSync(process.argv[2],'utf8');
const expected={
    "M3E_MANUAL_PARTIALS_ADVERSE_ORIGIN": {
        "actual": true,
        "workouts": 3,
        "oneStagePain": true,
        "painLoadReview": true,
        "oneStageBreakdown": true,
        "allThreeMethodsRefused": true,
        "exactOrigin": true,
        "independentEquipment": true,
        "coldReplay": true,
        "immutable": true
    },
    "M3E_MANUAL_PARTIALS_REENTRY": {
        "actual": true,
        "exactOrigin": true,
        "twoHeldReceipts": true,
        "missingToleranceRefused": true,
        "straightOnlyRefused": true,
        "consentRequired": true,
        "performedStages": 1,
        "cleared": true,
        "coldReplay": true,
        "immutable": true
    },
    "M3E_MANUAL_PARTIALS_STOPPED_REENTRY": {
        "actual": true,
        "approved": true,
        "skippedReceipt": true,
        "noInventedActual": true,
        "allMethodsSuspended": true,
        "exactOrigin": true,
        "provenance": true,
        "coldReplay": true,
        "immutable": true
    }
};
const lines=log.split(/\r?\n/);
for(const [marker,contract] of Object.entries(expected)){
    const prefix='# '+marker+' ';
    const found=lines.filter(line=>line.startsWith(prefix));
    assert.equal(found.length,1,marker+' must be emitted exactly once');
    assert.deepEqual(JSON.parse(found[0].slice(prefix.length)),contract,marker+' exact evidence mismatch');
}
const fields=Object.values(expected).reduce((sum,contract)=>sum+Object.keys(contract).length,0);
assert.equal(fields,29,'manual partials evidence field count');
console.log('M3E_MANUAL_PARTIALS_MARKER_CONTRACT',JSON.stringify({markers:3,fields,exact:true}));
