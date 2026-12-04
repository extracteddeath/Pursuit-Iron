import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { register } from 'node:module';
import * as api from '../modules/engine-api.js';

const hash = value => crypto.createHash('sha256').update(JSON.stringify(value, (key, item) => key === 'note' && typeof item === 'string' && /^Pursuit Engine \d+\.\d+\.\d+$/.test(item) ? 'Pursuit Engine [version]' : item)).digest('hex');
const configs = JSON.parse(fs.readFileSync(new URL('./m205-generation-parity-results.json', import.meta.url))).rows;
const goldenFile = new URL('./fixtures/engine-r11-reviewed-golden.json', import.meta.url);
const baseline = process.env.ENGINE_BASELINE ? await import(pathToFileURL(path.resolve(process.env.ENGINE_BASELINE, 'index.js'))) : api;
const create = Boolean(process.env.WRITE_ENGINE_GOLDEN);
const expected = create ? [] : JSON.parse(fs.readFileSync(goldenFile));
const actualRows = [];
// Diagnostic only: compare with the exact base tree supplied by CI. This
// does not replace the certified golden or weaken any assertion.
const compareBase = process.env.ENGINE_COMPARE_BASE
    ? await import(pathToFileURL(path.resolve(process.env.ENGINE_COMPARE_BASE,'modules/engine-api.js'))) : null;
const baseCertified=compareBase ? JSON.parse(fs.readFileSync(path.resolve(process.env.ENGINE_COMPARE_BASE,
    'verification/fixtures/engine-r11-reviewed-golden.json'),'utf8')) : null;
// The R22 display-only correction is strictly limited to these three exact
// session-name suffixes. Never normalize numerical or structural fields.
const displayRenames={'back squat':'Back Squat','deadlift':'Deadlift','overhead press':'Overhead Press'};
function reviewedDisplayChange(d) {
    if (/^\/cells\/\d+\/note$/.test(d.path) && d.before === 'Pursuit Engine 0.65.26' && d.after === 'Pursuit Engine 0.65.27') return true;
    if (/^\/cells\/\d+\/note$/.test(d.path) && d.before === 'Pursuit Engine 0.65.25' && d.after === 'Pursuit Engine 0.65.26') return true;
    if (/^\/cells\/\d+\/note$/.test(d.path) && d.before === 'Pursuit Engine 0.65.24' && d.after === 'Pursuit Engine 0.65.25') return true;
    if (/^\/cells\/\d+\/note$/.test(d.path) && d.before === 'Pursuit Engine 0.65.23' && d.after === 'Pursuit Engine 0.65.24') return true;
    if (/^\/cells\/\d+\/note$/.test(d.path) && d.before === 'Pursuit Engine 0.65.22' && d.after === 'Pursuit Engine 0.65.23') return true;
    if (/^\/cells\/\d+\/note$/.test(d.path) && d.before === 'Pursuit Engine 0.65.21' && d.after === 'Pursuit Engine 0.65.22') return true;
    if (/^\/cells\/\d+\/note$/.test(d.path) && d.before === 'Pursuit Engine 0.65.20' && d.after === 'Pursuit Engine 0.65.21') return true;
    if (/^\/cells\/\d+\/note$/.test(d.path) && d.before === 'Pursuit Engine 0.65.19' && d.after === 'Pursuit Engine 0.65.20') return true;
    // Exact version-label transition only; the certified numerical hash is unchanged.
    if (/^\/cells\/\d+\/note$/.test(d.path) && d.before === 'Pursuit Engine 0.65.18' && d.after === 'Pursuit Engine 0.65.19') return true;
    if (/^\/cells\/\d+\/note$/.test(d.path) && d.before === 'Pursuit Engine 0.65.17' && d.after === 'Pursuit Engine 0.65.18') return true;
    if (/^\/cells\/\d+\/note$/.test(d.path) && d.before === 'Pursuit Engine 0.65.16' && d.after === 'Pursuit Engine 0.65.17') return true;
    if (/^\/cells\/\d+\/note$/.test(d.path) && d.before === 'Pursuit Engine 0.65.15' && d.after === 'Pursuit Engine 0.65.16') return true;
    if (/^\/cells\/\d+\/note$/.test(d.path) && (['Pursuit Engine 0.65.10','Pursuit Engine 0.65.11','Pursuit Engine 0.65.12','Pursuit Engine 0.65.13'].includes(d.before) && d.after === 'Pursuit Engine 0.65.14' || d.before === 'Pursuit Engine 0.65.14' && d.after === 'Pursuit Engine 0.65.15')) return true;
    return /^\/sessions\/\d+\/name$/.test(d.path) && typeof d.before==='string' &&
        Object.entries(displayRenames).some(([old,next])=>d.before.endsWith(' — '+old) &&
            d.after===d.before.slice(0,-old.length)+next);
}
const project = (engine,p) => ({
    sessions:p.nextEngine.program.sessions, weeks:p.nextWeekPrescriptions,
    cells:p.days.flatMap(day=>day.exercises.flatMap((id,slot)=>[1,3,6].map(w=>engine.shell.computeCell(p,day,id,slot,w)))),
    volume:engine.shell.weeklyVolume(p),weekPlan:engine.shell.buildWeekPlan(p)
});
function projectionDiff(before,after,at='',out=[]) {
    if (Object.is(before,after)) return out;
    if (before && after && typeof before==='object' && typeof after==='object' &&
        Array.isArray(before)===Array.isArray(after)) {
        for(const key of new Set([...Object.keys(before),...Object.keys(after)]))
            projectionDiff(before[key],after[key],at+'/'+key,out);
    } else out.push({path:at,before,after});
    return out;
}
if (!create) {
    const ex = api.shell.EX_BY_ID['bb-bench'];
    api.shell.setLoadInc(7, 'kg');
    assert.equal(api.shell.loadStep(ex, 'kg'), 7, 'global inventory preference reaches the canonical load calculation');
    api.shell.setExLoadInc({ 'bb-bench': { v: 3, unit: 'kg' } });
    assert.equal(api.shell.loadStep(ex, 'kg'), 3, 'exercise-specific preference wins');
    api.shell.setGymLimits({ limitUnit: 'lb', limits: { barbell: 315 } });
    assert.equal(api.shell.gymCapFor(ex, 'lb'), 315);
    api.shell.setLoadInc(0, null);
    api.shell.setExLoadInc(null);
    api.shell.setGymLimits(null);
}
const now = Date.now;
Date.now = () => 1791388800000;
try {
    for (const [i, row] of configs.entries()) {
        const engine = create ? baseline : api;
        const p = engine.generateNextProgramForShell({ config: row.config, legacyExercises: engine.shell.EXERCISES, seed: row.seed, makeId: () => `golden-${i}` }).program;
        const projection = {
            sessions: p.nextEngine.program.sessions,
            weeks: p.nextWeekPrescriptions,
            cells: p.days.flatMap(day => day.exercises.flatMap((id, slot) => [1, 3, 6].map(w => engine.shell.computeCell(p, day, id, slot, w)))),
            volume: engine.shell.weeklyVolume(p),
            weekPlan: engine.shell.buildWeekPlan(p)
        };
        const actual = { name: row.name ?? `${row.config.split}-${i}`, hash: hash(projection) };
        if(compareBase && !create) {
            const old=compareBase.generateNextProgramForShell({config:structuredClone(row.config),
                legacyExercises:compareBase.shell.EXERCISES,seed:row.seed,makeId:()=>`golden-${i}`}).program;
            const previous=project(compareBase,old);
            const differences=projectionDiff(previous,projection);
            console.log('BASE_GENERATION_COMPARISON '+JSON.stringify({index:i,name:actual.name,
                baseHash:hash(previous),certifiedHash:baseCertified[i]?.hash,candidateHash:actual.hash,
                baseMatchesCertified:hash(previous)===baseCertified[i]?.hash,
                exactMatch:actual.hash===hash(previous),differenceCount:differences.length,
                paths:differences.slice(0,40).map(d=>d.path),samples:differences.slice(0,12)}));
            assert.equal(hash(previous),baseCertified[i]?.hash,'Exact base must match its own certified golden: '+actual.name);
            // R23: precisely one reviewed deterministic programming transition.
            // Preserve the full numerical hash gate for all other cases. Verify
            // the actual work weeks independently before accepting the new hash.
            const reviewedDirectDose = actual.name==='strength_fb-6' &&
                hash(previous)==='e652d4f545c3da0345aec088cc93e1ddf5038a5fef26a02355bc1e2153f1d04f' &&
                actual.hash==='36f1984e000d337f30c4647be9a42bcdf34f63699a3b450b0b2eb5157b138ed5';
            const reviewedScheduledRecovery = actual.name==='ulppl-7' &&
                hash(previous)==='ba284b604255723393ed94341a5195724b99ce1ed4e63189526ca2a075d239bb' &&
                actual.hash==='39fdbd610046349e8c5902027950f5970a54801bfe55ad11b81390bca8887ab9';
            if(reviewedDirectDose){
                let gain=0;
                const anchors=s=>s.sessions.map(d=>d.exercises.filter(e=>['primary_strength','secondary_strength','strength_support'].includes(e.role))
                    .map(e=>[e.exerciseId,e.role,e.sets,e.prescription,e.progressionStyle]));
                for(let week=1;week<=row.config.weeks;week++){
                    const before=compareBase.captureShellVolumeSnapshot(old,week,compareBase.shell.EXERCISES);
                    const after=api.captureShellVolumeSnapshot(p,week,api.shell.EXERCISES);
                    assert.ok(before&&!before.missing&&after&&!after.missing);
                    assert.deepEqual(anchors(after),anchors(before),'Reviewed direct-dose improvement must preserve executable strength prescriptions');
                    assert.ok(after.sessions.every(d=>d.estimatedMinutes<=d.maxMinutes),'Reviewed direct work must fit the time cap');
                    assert.ok(after.muscleLedger.triceps.directSets>=before.muscleLedger.triceps.directSets,'No loss of direct triceps dose');
                    gain+=after.muscleLedger.triceps.directSets-before.muscleLedger.triceps.directSets;
                }
                assert.ok(gain>0,'Reviewed programming change must deliver actual direct-dose improvement');
                console.log('REVIEWED_DIRECT_DOSE_DIFFERENTIAL '+JSON.stringify({name:actual.name,totalTricepsDirectSetGain:gain}));
            }else if(actual.name==='strength_fb-6'&&
                hash(previous)==='36f1984e000d337f30c4647be9a42bcdf34f63699a3b450b0b2eb5157b138ed5'&&
                actual.hash==='30e26704d8224302391a76604abb7ae3d5d60e50cf83ddbe336c6fdb3ab58553'){
                const expectedPaths=['/weeks/next-3-friday:5/5/sets','/weeks/next-3-friday:5/6/sets','/cells/47/sets'];
                const numeric=differences.filter(d=>!reviewedDisplayChange(d));
                assert.deepEqual(numeric.map(d=>d.path).sort(),expectedPaths.sort());
                assert.ok(numeric.every(d=>d.before===1&&d.after===2));
                for(let week=1;week<=row.config.weeks;week++){
                    const before=compareBase.captureShellVolumeSnapshot(old,week,compareBase.shell.EXERCISES);
                    const after=api.captureShellVolumeSnapshot(p,week,api.shell.EXERCISES);
                    assert.ok(before&&!before.missing&&after&&!after.missing);
                    assert.ok(after.sessions.every(d=>d.estimatedMinutes<=d.maxMinutes));
                    const prior=before.sessions.flatMap(d=>d.exercises);
                    const next=after.sessions.flatMap(d=>d.exercises);
                    assert.equal(prior.length,next.length);
                    assert.deepEqual(next.map(e=>[e.exerciseId,e.role,e.prescription,e.progressionStyle]),
                        prior.map(e=>[e.exerciseId,e.role,e.prescription,e.progressionStyle]));
                    const changed=next.filter((e,i)=>e.sets!==prior[i].sets);
                    assert.equal(changed.length,week>=5?1:0);
                    if(changed.length){
                        assert.equal(changed[0].role,'hypertrophy_isolation');
                        assert.ok(/triceps|tricep|pressdown|kickback/i.test(changed[0].exerciseId),
                            'Only the intended direct triceps accessory may change');
                        assert.equal(after.muscleLedger.triceps.directSets,before.muscleLedger.triceps.directSets+1);
                    }
                }
            }else if(reviewedScheduledRecovery){
                assert.equal(row.config.deload,true);
                assert.equal(row.config.weeks,6);
                assert.ok(differences.every(d => reviewedDisplayChange(d) || /^\/weeks\/[^/]+\/6\/sets$/.test(d.path) ||
                    (d.path.match(/^\/cells\/(\d+)\/sets$/)?.[1] % 3 === 2)),
                    'Only the final work week and its executable set cells may change');
                const snapshot = week => api.captureShellVolumeSnapshot(p,week,api.shell.EXERCISES);
                const dose = session => session.exercises.reduce((sets, exercise) => sets + exercise.sets, 0);
                const penultimate=snapshot(5), final=snapshot(6), deload=snapshot(7);
                assert.ok([penultimate,final,deload].every(s => s && !s.missing));
                assert.ok(final.sessions.every((s,i) => s.estimatedMinutes<=s.maxMinutes &&
                    dose(s)>=dose(penultimate.sessions[i]) && dose(s)>dose(deload.sessions[i])),
                    'The explicit deload must own the dose reduction and the final work must fit');
            }else assert.ok(differences.every(reviewedDisplayChange),'Unexpected training projection change: '+actual.name+' '+JSON.stringify(differences.slice(0,12)));
        }
        if (create) expected.push(actual);
        else {
            actualRows.push(actual);
            // Keep the full deterministic comparison available even when a
            // deliberate generation change affects more than one fixture.
            console.log('GENERATION_DIFFERENTIAL ' + JSON.stringify({
                index: i, ...actual, previousHash: expected[i]?.hash,
                goal: row.config.goal, split: row.config.split, session: row.config.session,
                phase: p.nextEngine.program.phase,
                workingSetsByWeek: [1, 3, 6].map(week => p.days.reduce((sum, day) =>
                    sum + day.exercises.reduce((n, id, slot) =>
                        n + (Number(engine.shell.computeCell(p, day, id, slot, week).sets) || 0), 0), 0)),
                sessions: p.nextEngine.program.sessions.map(s => ({
                    intent: s.intent, estimatedMinutes: s.estimatedMinutes, maxMinutes: s.maxMinutes,
                    exercises: s.exercises.map(e => [e.exerciseId, e.sets])
                })),
                audit: p.nextEngine.program.audit.result
            }));
        }
    }
} finally { Date.now = now; }
if (create) {
    fs.mkdirSync(new URL('./fixtures/', import.meta.url), { recursive: true });
    fs.writeFileSync(goldenFile, JSON.stringify(expected, null, 2) + '\n');
} else {
    register('./import-loader.mjs', import.meta.url);
    const app = await import('../modules/App.js');
    assert.deepEqual(Object.keys(app).filter(name => name in api), [],
        'UI must not recreate the canonical computation export surface');
    const appSource=fs.readFileSync(new URL('../modules/App.js',import.meta.url),'utf8');
    assert.match(appSource,/from ['"]\.\/engine-api\.js['"]/,'UI consumes the maintained computation boundary');
    assert.doesNotMatch(appSource,/from ['"]\.\/training-domain(?:\/|\.js)/,'UI cannot bypass the computation boundary');
    for(const file of fs.readdirSync(new URL('./',import.meta.url)).filter(file=>file.endsWith('.mjs'))){
        const source=fs.readFileSync(new URL('./'+file,import.meta.url),'utf8');
        for(const match of source.matchAll(/import\s*(?:[\w$]+\s*,\s*)?\{([^{};]+)\}\s*from\s*['"][^'"]*App\.js['"]/g)){
            const names=match[1].split(',').map(value=>value.trim().split(/\s+as\s+/)[0]);
            assert.deepEqual(names.filter(name=>name in api),[],file+': import computation from engine-api, UI from App');
        }
    }
    const files = fs.readdirSync(new URL('../modules/training-domain/', import.meta.url));
    for (const file of files) {
        const source = fs.readFileSync(new URL('../modules/training-domain/' + file, import.meta.url), 'utf8');
        assert.doesNotMatch(source, /from\s*['"](?:react|react\/|lucide-react)|\b(?:window|document|localStorage|sessionStorage|navigator)\s*[.[]/);
    }
    assert.doesNotMatch(fs.readFileSync(new URL('../engine-lab/canonical-export.mjs', import.meta.url), 'utf8'), /@babel\/(?:parser|traverse)|\btraverse\s*\(/);
}
if (!create) assert.deepEqual(actualRows, expected, 'All certified generation differential projections must match');
console.log(`PASS M228: ${configs.length} R11 reviewed golden projections, one computation import/export boundary and browser-free computation; canonical exporter has zero declaration extraction.`);
