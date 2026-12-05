import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateRawSync} from 'node:zlib';
import {decodeLegacySharedWeek,convertLegacySharedWeek} from './legacy-program-share.mjs';
import {compileSharedProgramImport,exportSharedWeek} from './program-sharing.mjs';
import {reviewPlanOperation,applyPlanOperation,fingerprint} from './plan-operations.mjs';
const source={n:'Bench and squat',w:4,c:['strength','intermediate','s60',0],d:[
    ['Bench',[['bb-bench',4,'5-8','2',180]],0],
    ['Squat',[['back-squat',3,'5-8','',null]],0]]};
function encode(data,compressed=false){
    const bytes=Buffer.from(JSON.stringify(data)),body=(compressed?'z':'j')+(compressed?deflateRawSync(bytes):bytes).toString('base64url');
    let h=0x811c9dc5;for(const c of body){h^=c.charCodeAt(0);h=Math.imul(h,0x01000193)>>>0;}
    return 'PI2-'+body+'-'+(h%1679616).toString(36).padStart(4,'0');
}
const choices=[
    {dayIndex:0,slotIndex:0,exerciseId:'barbell_bench',role:'primary_strength',method:'double',loadingMode:'external_load',activeSeconds:35,setupSeconds:60},
    {dayIndex:1,slotIndex:0,exerciseId:'back_squat',role:'primary_strength',method:'double',loadingMode:'external_load',activeSeconds:35,setupSeconds:60,rir:3,restSeconds:180}];
const request=code=>({operation:'import_shared_week',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'legacy-import',
    code,legacyPhase:'strength_accumulation',legacyResolutions:choices,repeatWeeks:2,equipment:['barbell','bench','rack'],
    allowBodyweight:false,allowSupersets:false,includeWarmups:false,maximumSessionSeconds:3600,calendar:{}});
test('existing PI2 plain and compressed week codes preserve encoded prescriptions and require explicit missing values',async()=>{
    for(const compressed of [false,true]){
        const code=encode(source,compressed),r=await decodeLegacySharedWeek(code);
        assert.equal(r.status,'legacy_share_decoded',JSON.stringify(r));
        assert.ok(r.days[0].slots[0].canonicalCandidates.includes('barbell_bench'));
        assert.ok(r.days[1].slots[0].canonicalCandidates.includes('back_squat'));
        assert.equal(r.days[1].slots[0].rir,null);
        assert.equal(r.days[1].slots[0].restSeconds,null);
        assert.equal(r.originalCustomExercisesMayHaveBeenOmittedBySender,true);
        assert.equal((await convertLegacySharedWeek(code,{phase:'strength_accumulation'})).reason,'EXACT_PI2_SLOT_RESOLUTIONS_REQUIRED');
        const compiled=await compileSharedProgramImport(request(code));
        assert.equal(compiled.status,'shared_program_compiled',JSON.stringify(compiled));
        assert.equal(compiled.plan.sharedImport.legacySource.sourceWeeks,4);
        assert.equal(compiled.plan.weeks.length,2);
        assert.equal(compiled.plan.weeks[0].sessions[0].label,'Bench');
        assert.deepEqual(compiled.plan.weeks[0].sessions[0].exercises[0].prescription.reps,[5,8]);
        assert.equal(compiled.plan.weeks[0].sessions[0].exercises[0].sets,4);
        assert.equal(compiled.plan.weeks[0].sessions[1].exercises[0].prescription.rir,3);
        assert.equal((await compileSharedProgramImport({...request(code),legacyResolutions:[{...choices[0],rir:1},choices[1]]})).reason,'EXACT_PI2_PRESCRIPTION_RESOLUTION_REQUIRED');
        assert.equal((await compileSharedProgramImport({...request(code),legacyResolutions:[{...choices[0],restSeconds:90},choices[1]]})).reason,'EXACT_PI2_PRESCRIPTION_RESOLUTION_REQUIRED');
        assert.equal((await compileSharedProgramImport({...request(code),legacyResolutions:[choices[0],null]})).reason,'EXACT_PI2_SLOT_RESOLUTIONS_REQUIRED');
        assert.equal((await decodeLegacySharedWeek(code.slice(0,-1)+(code.endsWith('a')?'b':'a'))).reason,'PI2_CHECKSUM_MISMATCH');
        const w={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[]};
        const review=await reviewPlanOperation(w,request(code));
        assert.equal(review.status,'operation_review',JSON.stringify(review));
        const forged=structuredClone(review);forged.proposal.plan.weeks[0].sessions[0].exercises[0].sets=1;
        forged.approvalFingerprint=await fingerprint(forged.proposal);
        assert.equal((await applyPlanOperation(w,forged,{accepted:true,fingerprint:forged.approvalFingerprint})).reason,'SHARED_IMPORT_REVIEW_CHANGED');
        const applied=await applyPlanOperation(w,review,{accepted:true,fingerprint:review.approvalFingerprint});
        assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
        const portable=await exportSharedWeek(compiled.plan,compiled.plan.weeks[0].id,'New share');
        assert.equal(portable.status,'program_share_ready',JSON.stringify(portable));
        assert.ok(portable.text.includes('Squat'));
    }
});
test('PI2 unknown movements and malformed data cannot become guessed prescriptions',async()=>{
    const unknown=structuredClone(source);unknown.d[0][1][0][0]='missing-exercise';
    const code=encode(unknown),decoded=await decodeLegacySharedWeek(code);
    assert.deepEqual(decoded.days[0].slots[0].canonicalCandidates,[]);
    assert.equal((await compileSharedProgramImport(request(code))).reason,'EXACT_PI2_PRESCRIPTION_RESOLUTION_REQUIRED');
    const invalid=structuredClone(source);invalid.d[0][1][0][3]=' ';
    assert.equal((await decodeLegacySharedWeek(encode(invalid))).reason,'PI2_SLOT_REVIEW_REQUIRED');
    invalid.c[0]={secret:'untrusted metadata'};
    assert.equal((await decodeLegacySharedWeek(encode(invalid))).reason,'INVALID_PI2_PROGRAM');
    const tooBig={...source,n:'x'.repeat(110000)};
    assert.equal((await decodeLegacySharedWeek(encode(tooBig,true))).reason,'PI2_COMPRESSION_OR_SIZE_UNSUPPORTED');
});
