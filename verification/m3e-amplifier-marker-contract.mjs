import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// Treat the emitted runtime evidence as a strict contract, not a
// substring or green job status. Each named marker must occur exactly once.
const log=readFileSync(process.argv[2],'utf8');
const expected={
    M3E_AMPLIFIER_SHORT_REENTRY_GUARD:{actual:true,protectedSets:3,omittedSets:2,completeShortNotComparable:true,
        noOlderBypass:true,oneFullStillHeld:true,twoFullReentry:true,exactLineage:true,coldReplay:true,immutable:true},
    M3E_AMPLIFIER_UNMARKED_LINEAGE:{actual:true,unmarkedRetained:true,oneFreshHeld:true,twoFreshReentry:true,
        exactOrigin:true,noOlderBypass:true,tamperRefused:true,explicitReentryClears:true,coldReplay:true,immutable:true,completedWorkouts:8},
    M3E_AMPLIFIER_UNMARKED_ORIGIN:{actual:true,unmarkedBeforeHold:true,exactScope:true,corruptOriginRefused:true,
        missingOriginRefused:true,missingHeldRefused:true,explicitReentry:true,coldReplay:true,immutable:true,completedWorkouts:8},
    M3E_AMPLIFIER_REENTRY_AUTHORITY:{actual:true,missingBeforeHoldRefused:true,nonconsecutiveRefused:true,
        missingStraightRefused:true,unreportedRefused:true,validReentry:true,laterFeedbackPreservesAsOf:true,
        exactScope:true,coldReplay:true,immutable:true,completedWorkouts:8},
    M3E_AMPLIFIER_SUPERSEDED_ORIGIN:{actual:true,staleHoldRefused:true,staleReentryRefused:true,exactNewOrigin:true,
        freshAdverseRetainedAcrossUnmarked:true,validPriorReentry:true,coldReplay:true,immutable:true},
    M3E_AMPLIFIER_GUARD_AUTHORITY:{actual:true,validGuard:true,unrelatedEquipmentRefused:true,nonAdverseGuardRefused:true,
        earnedReentryNotBypassed:true,completedReentryNotBypassed:true,newAdverseWins:true,coldReplay:true,immutable:true,completedWorkouts:8}
};
for(const [marker,contract] of Object.entries(expected)){
    const prefix='# '+marker+' ';
    const lines=log.split(/\r?\n/).filter(line=>line.startsWith(prefix));
    assert.equal(lines.length,1,marker+' must be emitted exactly once');
    const actual=JSON.parse(lines[0].slice(prefix.length));
    assert.deepEqual(actual,contract,marker+' exact evidence mismatch');
    console.log(marker+' exact contract verified ('+Object.keys(contract).length+' fields)');
}
console.log('M3E_AMPLIFIER_MARKER_CONTRACT',JSON.stringify({markers:Object.keys(expected).length,
    fields:Object.values(expected).reduce((n,x)=>n+Object.keys(x).length,0),completedWorkouts:8,exact:true}));

// Independent new contract; retain the original six-marker summary.
const incompleteMarker='M3E_AUTOMATIC_AMPLIFIER_INCOMPLETE_REENTRY';
const incompleteExpected={actual:true,stoppedRetained:true,partialRetained:true,interruptedRetained:true,
    noInventedActuals:true,unmarkedRetained:true,oneFreshHeld:true,twoFreshReentry:true,
    completedRetrialClears:true,exactOrigin:true,coldReplay:true,immutable:true};
const incompletePrefix='# '+incompleteMarker+' ';
const incompleteLines=log.split(/\r?\n/).filter(line=>line.startsWith(incompletePrefix));
assert.equal(incompleteLines.length,1,incompleteMarker+' must be emitted exactly once');
assert.deepEqual(JSON.parse(incompleteLines[0].slice(incompletePrefix.length)),incompleteExpected,incompleteMarker+' exact evidence mismatch');
console.log('M3E_AUTOMATIC_AMPLIFIER_INCOMPLETE_REENTRY_CONTRACT',JSON.stringify({fields:Object.keys(incompleteExpected).length,exact:true}));
