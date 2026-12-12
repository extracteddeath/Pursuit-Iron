import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const marker='M3E_CUSTOM_SHORT_SESSION';
const expected={actual:true,planned:6,retained:2,exactCatalog:true,forgedCreditRefused:true,
    exactStock:true,omission:true,exactReceipts:true,fullNextDose:true,heldLoad:true,coldReplay:true,immutable:true};
const prefix='# '+marker+' ';
const lines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(prefix));
assert.equal(lines.length,1,marker+' must occur exactly once');
assert.deepEqual(JSON.parse(lines[0].slice(prefix.length)),expected);
console.log(marker+'_CONTRACT',JSON.stringify({fields:Object.keys(expected).length,exact:true}));
