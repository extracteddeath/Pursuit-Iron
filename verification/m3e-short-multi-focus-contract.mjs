import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const marker='M3E_SHORT_MULTI_FOCUS_BALANCE';
const expected={actual:true,planned:[3,3,5],retained:[3,2,4],estimatedSeconds:1710,
    protectedStrength:true,balancedDirectDose:true,noSingleton:true,exactReview:true,actualOmissions:true,
    exactReceipts:true,fullNextDose:true,heldLoad:true,coldReplay:true,immutable:true};
const prefix='# '+marker+' ';
const lines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(prefix));
assert.equal(lines.length,1,marker+' must occur exactly once');
assert.deepEqual(JSON.parse(lines[0].slice(prefix.length)),expected);
console.log(marker+'_CONTRACT',JSON.stringify({fields:Object.keys(expected).length,exact:true}));

const coverageMarker='M3E_SHORT_FOCUS_COVERAGE';
const coverageExpected={actual:true,planned:[3,3,3,3],retained:[3,0,3,3],estimatedSeconds:1710,
    bothFocusCovered:true,protectedStrength:true,duplicateOmitted:true,noInventedActuals:true,
    exactReceipts:true,fullNextDose:true,heldLoad:true,coldReplay:true,immutable:true};
const coveragePrefix='# '+coverageMarker+' ';
const coverageLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(coveragePrefix));
assert.equal(coverageLines.length,1,coverageMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(coverageLines[0].slice(coveragePrefix.length)),coverageExpected);
console.log(coverageMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(coverageExpected).length,exact:true}));
