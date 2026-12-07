import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { EXERCISES, STORE_VERSION } from '../modules/engine-api.js';

import { generateNextProgramForShell } from '../modules/next-engine/app-shell-adapter.js';
import { nextProgramToShellProgram } from '../modules/next-engine/app-shell-adapter.js';
import { createExerciseMap } from '../modules/next-engine/exercise-db.js';
import { createTrainingSetEvents } from '../modules/next-engine/events.js';
import { deriveMuscleLedger } from '../modules/next-engine/ledgers.js';
import { estimateSessionMinutes } from '../modules/next-engine/realizer.js';
import { auditProgram } from '../modules/next-engine/arbiter.js';

const config = { name: 'M199 volume repair', split: 'ulppl', days: 5, session: 's90', goal: 'both', experience: 'intermediate', weeks: 6,
    equipment: ['barbell', 'rack', 'dumbbell', 'bench', 'cable', 'machine', 'smith', 'pullup', 'legpress'], barbellCap: 3 };
const built = generateNextProgramForShell({ config, legacyExercises: EXERCISES, seed: 199 });
const engine = structuredClone(built.nextProgram), map = createExerciseMap([]);
const rows = engine.sessions.flatMap(s => s.exercises.map(e => ({ s, e }))).filter(x => map.get(x.e.exerciseId).movementFamily === 'horizontal_pull');
if (rows.length === 1) {
    const source = rows[0], destination = engine.sessions.find(s => s !== source.s && ['upper', 'full', 'strength_full', 'pull'].includes(s.intent));
    const extra = structuredClone(source.e), at = destination.exercises.findIndex(e => !map.get(e.exerciseId).flags.compound);
    destination.exercises.splice(at < 0 ? destination.exercises.length : at, 0, extra); rows.push({ s: destination, e: extra });
}
if (rows[0].s === rows[1].s) {
    const item = rows[1], destination = engine.sessions.find(s => s !== item.s && ['upper', 'full', 'strength_full', 'pull'].includes(s.intent));
    assert.ok(destination);
    item.s.exercises.splice(item.s.exercises.indexOf(item.e), 1);
    destination.exercises.push(item.e); item.s = destination;
}
for (const { e } of rows.slice(0, 2)) { e.exerciseId = 'cs-db-row'; e.name = 'Chest-Supported Dumbbell Row'; e.sets = 2; }
engine.sessions.forEach(s => { s.estimatedMinutes = estimateSessionMinutes(s.exercises); });
engine.events = createTrainingSetEvents(engine.sessions, built.request.customExercises);
engine.muscleLedger = deriveMuscleLedger(engine.events); engine.audit = auditProgram(engine, built.request);
assert.equal(engine.audit.result, 'pass');
const fixture = nextProgramToShellProgram(engine, config, EXERCISES, () => 'm199-browser-volume');
fixture.nextEngine = { ...built.program.nextEngine, ...fixture.nextEngine, program: engine, request: built.request };

const root = new URL('../', import.meta.url).pathname;
const mime = { '.js': 'text/javascript', '.mjs':'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = path.join(root, pathname === '/' ? 'index.html' : pathname);
    if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', mime[path.extname(file)] ?? 'application/octet-stream'); res.end(fs.readFileSync(file));
});
await new Promise(resolve => server.listen(8767, '127.0.0.1', resolve));
let browser, page;
const errors = [];
try {
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    page.on('pageerror', e => errors.push(e.message));
    // Seed the incumbent fixture before the first app boot establishes archive authority.
    // Remove the initializer immediately afterward so subsequent reloads exercise real persistence.
    const initializer = await page.evaluateOnNewDocument((saved, v) => localStorage.setItem('wpb:v1', JSON.stringify({ v, savedAt: Date.now(), saved: [saved], pinnedId: saved.id,
        history: [], perf: {}, drafts: {}, cycles: [], custom: [], banned: [], equipDefault: saved.config.equipment, unit: 'lb', unitChosen: true,
        experience: 'intermediate', seenIntro: 999, seenWhatsNew: 999, theme: 'purple' })), fixture, STORE_VERSION);
    await page.goto('http://127.0.0.1:8767/', { waitUntil: 'networkidle0' });
    await page.removeScriptToEvaluateOnNewDocument(initializer.identifier);
    await page.waitForFunction(() => !!window.__pursuitMounted);
    const openPlan = async () => {
        await page.locator('[data-tab="plan"]').click();await page.locator('[aria-label="Open full program"]').click();
        await page.locator('button[title="Program details"]').click();
        await page.waitForFunction(() => [...document.querySelectorAll('[data-infocard] > button')].some(b => /Weekly volume/.test(b.textContent)));
        await page.evaluate(() => [...document.querySelectorAll('[data-infocard] > button')].find(b => /Weekly volume/.test(b.textContent)).click());
    };
    await openPlan();
    await page.waitForSelector('[data-volume-auto-fix]');
    const before = await page.evaluate(async id => {
        const { volumeAudit, plannedWeek } = await import('./modules/engine-api.js');
        const p = JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p => p.id === id);
        return { issues: volumeAudit(p).issues, weekIssues: Array.from({ length: 6 }, (_, i) => volumeAudit(p, i + 1).issues), counts: Array.from({ length: 6 }, (_, i) => plannedWeek(p, i + 1).sets) };
    }, fixture.id);
    assert.ok(before.issues.some(i => i.region === 'upper_back'));
    assert.equal(before.weekIssues[0].some(i => i.region === 'upper_back'), false, 'fixture has a healthy opening-week upper back');
    assert.ok(before.weekIssues.slice(1).some(issues => issues.some(i => i.region === 'upper_back')), 'later weeks still need repair');
    assert.equal(await page.$('[data-week-volume-check]'), null, 'healthy selected week must not display later-week shortfalls');
    assert.ok(await page.$('[data-block-volume-repair]'), 'full-block repair remains discoverable independently');
    for (let i=0;i<before.weekIssues.length;i++) assert.ok(before.weekIssues[i].every(issue=>issue.week===i+1), 'next-engine findings identify the actual week');
    // The details sheet and volume panel animate. A coordinate click immediately after DOM
    // attachment can miss a moving target on fast CI machines. Keep a real pointer click, but
    // let the locator wait for a visible, enabled target with a stable bounding box.
    await page.evaluate(() => {
        window.__m199AutoFixClicked = false;
        document.querySelector('[data-volume-auto-fix]').addEventListener('click', () => {
            window.__m199AutoFixClicked = true;
        }, { once: true });
    });
    await page.locator('[data-volume-auto-fix]').click();
    await page.waitForFunction(() => window.__m199AutoFixClicked === true);
    await page.waitForSelector('[data-program-review]');
    assert.equal(await page.evaluate(id => JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p => p.id === id)?.nextEngine?.volumeRepair?.status === 'success', fixture.id), false, 'preview must not apply a repair');
    await page.locator('[data-apply-program-review]').click();
    await page.waitForSelector('[data-volume-repair-status]', { timeout: 30000 });
    const feedback = await page.$eval('[data-volume-repair-status]', e => ({ status: e.getAttribute('data-volume-repair-status'), text: e.textContent }));
    assert.equal(feedback.status, 'success', feedback.text);
    await page.waitForFunction(id => JSON.parse(localStorage.getItem('wpb:v1'))?.saved?.find(p => p.id === id)?.nextEngine?.volumeRepair?.status === 'success', {}, fixture.id);
    const after = await page.evaluate(async id => {
        const { volumeAudit, plannedWeek } = await import('./modules/engine-api.js');
        const p = JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p => p.id === id);
        return { issues: volumeAudit(p).issues, counts: Array.from({ length: 6 }, (_, i) => plannedWeek(p, i + 1).sets), slots: p.days.reduce((n, d) => n + d.exercises.length, 0) };
    }, fixture.id);
    assert.equal(after.issues.length, 0); assert.equal(after.slots, fixture.days.reduce((n, d) => n + d.exercises.length, 0));
    assert.notDeepEqual(after.counts, before.counts);
    await page.screenshot({ path: path.join(root, 'verification/m199-volume-repair-phone.png'), fullPage: true });
    await page.reload({ waitUntil: 'networkidle0' }); await openPlan();
    assert.equal(await page.$('[data-volume-auto-fix]'), null, 'resolved warning must stay resolved after reload');
    const reloadCounts = await page.evaluate(async id => {
        const { plannedWeek } = await import('./modules/engine-api.js');
        const p = JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p => p.id === id);
        return Array.from({ length: 6 }, (_, i) => plannedWeek(p, i + 1).sets);
    }, fixture.id);
    assert.deepEqual(reloadCounts, after.counts);
    assert.deepEqual(errors, [], 'real UI must remain free of render/runtime errors');
    console.log(`PASS M199 browser Auto-fix: click -> canonical saved state -> audit -> reload; week counts ${before.counts.join('/')} -> ${after.counts.join('/')}; ${after.slots} stable exercise slots.`);
}
catch (error) {
    if (page) {
        await page.screenshot({ path: path.join(root, 'verification/m199-volume-repair-failure-phone.png'), fullPage: true }).catch(() => {});
        const diagnostic = await page.evaluate(id => {
            const saved = JSON.parse(localStorage.getItem('wpb:v1') || '{}').saved?.find(p => p.id === id);
            return { clickDelivered: window.__m199AutoFixClicked,
                feedback: document.querySelector('[data-volume-repair-status]')?.textContent,
                persistedRepair: saved?.nextEngine?.volumeRepair,
                visibleText: document.body.innerText.slice(-1800) };
        }, fixture.id).catch(() => null);
        console.error('Auto-fix browser failure:', JSON.stringify({ errors, diagnostic }));
    }
    throw error;
}
finally { if (browser) await browser.close(); await new Promise(resolve => server.close(resolve)); }
