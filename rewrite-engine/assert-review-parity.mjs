// Optimize and Refresh must produce identical programming. The last
// entry also records which command the athlete used.
import assert from 'node:assert/strict';
import {documentHolds} from './plan-document.mjs';

export function assertReviewParity(optimize,refresh){
    const expected=structuredClone(optimize);
    assert.ok(documentHolds(optimize)&&documentHolds(refresh));
    assert.equal(expected.edits.at(-1).operation,'optimize');
    assert.equal(refresh.edits.at(-1).operation,'refresh');
    expected.edits.at(-1).operation='refresh';
    assert.deepEqual(expected,refresh);
}
