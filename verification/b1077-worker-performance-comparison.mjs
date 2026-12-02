import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { generationInput } from './m265-generation-fixture.mjs';

// Real production worker transport, with no artificial delay, on both exact
// trees. This measures worker startup/serialization/computation/reply, not
// touchscreen or full UI navigation latency. Do not use a noisy timing ratio
// as a programming acceptance threshold.
const candidate = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
assert.ok(process.env.ENGINE_COMPARE_BASE, 'An exact predecessor checkout is required');
const baseline = path.resolve(process.env.ENGINE_COMPARE_BASE);
const builds = [baseline, candidate].map(root => JSON.parse(fs.readFileSync(path.join(root, 'RELEASE_MANIFEST.json'), 'utf8')).build);
assert.equal(builds[1], builds[0] + 1);
const servers = [];
let browser;
async function serve(root) {
    const server = http.createServer((req, res) => {
        const name = new URL(req.url, 'http://localhost').pathname;
        if (name === '/') {
            res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
            res.end('<!doctype html><title>Worker benchmark</title>');
            return;
        }
        const file = path.resolve(root, '.' + name);
        if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
            res.writeHead(404); res.end(); return;
        }
        res.writeHead(200, { 'Content-Type': name.endsWith('.js') ? 'text/javascript' : 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(fs.readFileSync(file));
    });
    servers.push(server);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return 'http://127.0.0.1:' + server.address().port;
}
const input = { ...generationInput(), seed: 34418 };
const fiveDays = { ...input.config, days: 5, split: 'ulppl', session: 's120',
    equipment: [...input.config.equipment, 'inclinebench'],
    strengthPreferences: {
        bench_press: { priority: 'primary', frequency: 2, secondaryExerciseId: 'inc-bb-bench' },
        back_squat: { priority: 'primary', frequency: 2 },
        deadlift: { priority: 'excluded' }, overhead_press: { priority: 'excluded' }
    }
};
const results = [];
const consolidation = builds[1] === 1096;
async function run(origin, operation, options) {
    const context = await browser.createBrowserContext();
    try {
        const page = await context.newPage();
        await page.setViewport({ width: 393, height: 852, isMobile: true, hasTouch: true });
        await page.setBypassServiceWorker(true);
        await page.goto(origin);
        return await page.evaluate(async ({ operation, options }) => {
            const { createGenerationClient } = await import('/modules/generation-runtime.js');
            const { captureShellVolumeSnapshot } = await import('/modules/engine-api.js');
            const { auditProgram } = await import('/modules/next-engine/arbiter.js');
            const { normalizeRequest, createMusclePrescriptions } = await import('/modules/next-engine/prescription.js');
            const client = createGenerationClient();
            let first;
            const samples = [];
            try {
                for (const temperature of ['cold', 'warm']) {
                    const start = performance.now();
                    const result = await client.run(operation, options, { settings: { restScale: 1 } });
                    const ms = Math.round(performance.now() - start);
                    // Independently inspect every returned executable week,
                    // outside the timed region. No fixture-specific set quota.
                    const programs = result.blocks ?? [result.program];
                    if (!programs.length || programs.some(p => !p?.nextEngine?.program)) throw Error('Missing generated program');
                    let sets = 0, weeks = 0, exercises = 0;
                    const workingWeeks=[];
                    for (const p of programs) {
                        for (let w = 1; w <= p.config.weeks; w++) {
                            const snap = captureShellVolumeSnapshot(p, w, options.legacyExercises);
                            if (!snap || snap.missing || snap.sessions.some(s => s.estimatedMinutes > s.maxMinutes + .001))
                                throw Error('Incomplete or over-capacity executable week');
                            const a = auditProgram({ ...p.nextEngine.program, sessions: snap.sessions, events: snap.events, muscleLedger: snap.muscleLedger }, normalizeRequest(p.nextEngine.request));
                            if (a.result !== 'pass') throw Error('Programming audit failed: ' + JSON.stringify(a.findings));
                            weeks++;
                            const req=normalizeRequest(p.nextEngine.request), phase=p.nextEngine.program.phase;
                            const focus=createMusclePrescriptions(req,phase).filter(t=>['high','primary','specialization'].includes(t.priority));
                            const rows=snap.sessions.flatMap(d=>d.exercises);
                            workingWeeks.push({phase,split:p.nextEngine.program.split.family,week:w,
                                sets:rows.reduce((n,e)=>n+e.sets,0),minutes:snap.sessions.reduce((n,d)=>n+d.estimatedMinutes,0),
                                days:snap.sessions.map(d=>({intent:d.intent,minutes:d.estimatedMinutes,max:d.maxMinutes,rows:d.exercises.map(e=>[e.exerciseId,e.sets,e.role])})),
                                singleAccessories:rows.filter(e=>e.sets===1&&['hypertrophy_compound','hypertrophy_isolation'].includes(e.role)).length,
                                focus:focus.map(t=>({muscle:t.muscle,direct:snap.muscleLedger[t.muscle].directSets,
                                    directPreferred:t.directPreferred,fractional:snap.muscleLedger[t.muscle].fractionalSets,preferred:t.preferred})),
                                regions:snap.regions});
                            for (const day of snap.sessions) {
                                exercises += day.exercises.length;
                                sets += day.exercises.reduce((n, e) => n + e.sets, 0);
                            }
                        }
                    }
                    samples.push({ temperature, ms, weeks, sets, exercises, workingWeeks });
                    if (!first) first = result;
                }
            } finally { client.dispose(); }
            return { samples, first };
        }, { operation, options });
    } finally { await context.close(); }
}
try {
    const origins = await Promise.all([serve(baseline), serve(candidate)]);
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome', headless: true,
        args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const cases = [
        { name: 'standalone-strength', operation: 'program', options: { ...input, config: { ...fiveDays, goal: 'strength' } } },
        { name: 'fixed-cycle', operation: 'cycle', options: { ...input, config: fiveDays, templateId: 'powerbuilding', adaptBetweenBlocks: true, adaptTrainingSplit: false } },
        { name: 'auto-coach', operation: 'cycle', options: { ...input, config: fiveDays, templateId: 'auto_coach', adaptBetweenBlocks: true, adaptTrainingSplit: false } }
    ];
    if(consolidation){
        const focus=['chest','biceps','triceps','traps','forearms'];
        cases.push({name:'focused-custom-10-5-3',operation:'cycle',options:{...input,seed:7010,templateId:'custom',
            blocks:[{phase:'hypertrophy_accumulation',weeks:10},{phase:'strength_accumulation',weeks:5},{phase:'peak',weeks:3}],
            adaptBetweenBlocks:true,adaptTrainingSplit:false,config:{...fiveDays,session:'s90',focus:Object.fromEntries(focus.map(m=>[m,1])),focusList:focus,pressingPreference:'inc-bb-bench'}}});
    }
    const pairCount=consolidation?10:2;
    for (const scenario of cases) {
        for (let pair = 0; pair < pairCount; pair++) {
            for (const version of pair % 2 === 0 ? [0, 1] : [1, 0]) {
                let measured;
                try { measured=await run(origins[version],scenario.operation,scenario.options); }
                catch(error){
                    if(!consolidation)throw error;
                    const failure={name:scenario.name,build:builds[version],pair,error:String(error)};
                    results.push(failure);console.log('WORKER_BENCHMARK_FAILURE',JSON.stringify(failure));continue;
                }
                const { samples, first }=measured;
                for (const sample of samples) results.push({ name: scenario.name, build: builds[version], pair, ...sample });
                if (pair === 0 && version === 0 && scenario.name === 'standalone-strength') {
                    cases.push({ name: 'saved-strength-refresh', operation: 'program', options: { ...input,
                        config: first.program.config, refreshSource: first.program, seed: first.program.seed } });
                }
                if (pair === 0 && version === 0 && scenario.name === 'fixed-cycle') {
                    const predecessor = first.blocks[0], source = first.blocks[1];
                    assert.ok(predecessor && source);
                    cases.push({ name: 'saved-phase-forecast-refresh', operation: 'program', options: { ...input,
                        config: source.config, refreshSource: source, forecastPredecessor: predecessor, seed: source.seed } });
                }
                if(consolidation&&pair===0&&version===0&&scenario.name==='focused-custom-10-5-3'){
                    const [entry,strength,peak]=first.blocks;
                    for(const [name,source,prior] of [['focused-saved-strength',strength,entry],['focused-saved-peak',peak,strength]]){
                        cases.push({name,operation:'program',options:{...input,config:source.config,refreshSource:source,forecastPredecessor:prior,seed:source.seed}});
                    }
                }
                console.log('WORKER_BENCHMARK', JSON.stringify({ name: scenario.name, build: builds[version], pair,
                    samples:samples.map(({workingWeeks,...sample})=>({...sample,...(pair===0?{workingWeeks:workingWeeks.map(({days,...week})=>week)}:{})})) }));
            }
        }
    }
    fs.writeFileSync(path.join(candidate, 'verification/worker-performance-comparison.json'), JSON.stringify({ builds, results }, null, 2) + '\n');
    if(!consolidation)assert.equal(results.length, cases.length * 8);
    else{
        const failures=results.filter(r=>r.error&&r.build===builds[1]);
        assert.equal(failures.length,0,'Candidate worker must complete every measured scenario: '+JSON.stringify(failures));
        const summary=[];
        const quantile=(sorted,p)=>sorted[Math.max(0,Math.ceil(p*sorted.length)-1)];
        for(const scenario of cases)for(const build of builds)for(const temperature of ['cold','warm']){
            const matched=results.filter(r=>r.name===scenario.name&&r.build===build&&r.temperature===temperature);
            const times=matched.map(r=>r.ms).sort((a,b)=>a-b);
            if(build===builds[1])assert.equal(times.length,pairCount,'Missing candidate measurements');
            if(times.length)summary.push({name:scenario.name,build,temperature,n:times.length,median:(times[Math.floor((times.length-1)/2)]+times[Math.ceil((times.length-1)/2)])/2,p95:quantile(times,.95),max:times.at(-1)});
        }
        console.log('WORKER_BENCHMARK_SUMMARY '+JSON.stringify(summary));
        assert.ok(results.some(r=>r.name==='focused-custom-10-5-3'&&r.build===builds[1]&&!r.error));
    }
} finally {
    if (browser) await browser.close();
    await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve))));
}
