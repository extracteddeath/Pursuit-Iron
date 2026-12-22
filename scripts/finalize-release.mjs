import fs from 'node:fs';
import crypto from 'node:crypto';
import { withPreloads, releaseRuntimeFiles, releaseAssetFiles } from './module-graph.mjs';
import { buildBundle, bundleFreshness } from './build-bundle.mjs';

// Finalize the CURRENT manifest only. Historical milestone scripts and workflows cannot rewrite
// this release, and this command never commits or pushes generated changes.
const read = file => fs.readFileSync(file, 'utf8');
const write = (file, value) => fs.writeFileSync(file, value);
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
const manifest = JSON.parse(read('RELEASE_MANIFEST.json'));
const profile = JSON.parse(read('BUILD_PROFILE.json'));
if (!Number.isSafeInteger(manifest.build) || manifest.build < 1)
    throw new Error('Release build must be a positive safe integer.');
if (process.argv.includes('--next-build')) {
    if (!Number.isSafeInteger(manifest.build + 1)) throw new Error('Release build limit reached.');
    manifest.build++;
}
manifest.uiMilestone = manifest.uiMilestone.replace(/^Build \d+\b/, `Build ${manifest.build}`);
profile.uiMilestone = manifest.uiMilestone;
write('modules/App.js', read('modules/App.js').replace(/const __BUILD__='\d+'/g, `const __BUILD__='${manifest.build}'`));
// The bundle includes App.js, so its build stamp is written first.
// Rebuilt only when a source changed, so unchanged finalization stays byte-identical.
if (bundleFreshness()) {
    const bundle = await buildBundle();
    console.log(`Bundle: ${bundle.chunks} chunks from ${bundle.manifest.inputs.files} source files.`);
}
const runtimeFiles = releaseRuntimeFiles(read('index.html'));

write('modules/App.js', read('modules/App.js').replace(/const __BUILD__='\d+'/g, `const __BUILD__='${manifest.build}'`));
write('index.html', withPreloads(read('index.html').replace(/build(:|=)'\d+'/g, `build$1'${manifest.build}'`)));
if (!read('modules/next-engine/config.js').includes(`ENGINE_VERSION = '${manifest.engineVersion}'`))
    throw new Error('Manifest and engine version must agree before finalizing.');

profile.nextRuntimeModules = runtimeFiles.filter(file => file.startsWith('modules/next-engine/')).length;
delete profile.shadowRuntimeModules;

const index = read('index.html');
const webManifest = JSON.parse(read('manifest.webmanifest'));
const pageAssets = [...index.matchAll(/(?:href|src)="(\.\/[^"]+)"/g)].map(match => match[1]);
const manifestAssets = (webManifest.icons ?? []).map(icon => icon.src).filter(src => typeof src === 'string' && src.startsWith('./'));
const staticShell = ['./index.html', './privacy.html', './gallery.json', ...pageAssets, ...manifestAssets]
    .filter(file => file !== './sw.js' && fs.existsSync(file.slice(2)));
const shell = [...new Set([
    ...staticShell,
    ...(fs.existsSync('modules/bundle/manifest.json') ? [] : ['./modules/App.js']),
    ...runtimeFiles.map(file => `./${file}`),
    ...releaseAssetFiles(runtimeFiles).map(file => `./${file}`)
])].sort();

// Browsers detect updates from sw.js bytes. Even a repair at the same build must produce a new
// worker and isolated cache when any offline asset changes; the worker itself is outside this hash.
const shellRevision = sha(shell.map(file => `${file}:${sha(fs.readFileSync(file.slice(2)))}\n`).join('')).slice(0, 16);
manifest.cache = `${manifest.cache.replace(/-r[0-9a-f]{16}$/, '').replace(/-b\d+$/, `-b${manifest.build}`)}-r${shellRevision}`;
profile.cache = manifest.cache;

write('sw.js', read('sw.js')
    .replace(/^\/\* Pursuit Iron 4\.0[^\n]*\*\//, `/* Pursuit Iron 4.0 — ${manifest.milestone} production release. */`)
    .replace(/const CACHE="[^"]+"/, `const CACHE="${manifest.cache}"`)
    .replace(/const SHELL=\[(.*?)\];/s, `const SHELL=${JSON.stringify(shell, null, 2)};`));
write('BUILD_PROFILE.json', JSON.stringify(profile, null, 2) + '\n');

// Current hashes describe current JS. Historical TypeScript/source-engine hashes live in git;
// absent source files must not appear to certify this runtime.
for (const key of ['shadowEngineVersion','validatedLiveBaseline','sourceNextEngineAggregate','sourceShadowEngineAggregate',
    'sourceFiles','shadowSourceFiles','baselineSourceNextEngineAggregate','baselineSourceFiles']) delete manifest[key];
manifest.sourceFilesStatus = 'JavaScript modules are the maintained production source. Runtime and UI hashes certify this release; historical source provenance is retained in git.';
manifest.runtimeFiles = Object.fromEntries(runtimeFiles.map(file => [file, sha(fs.readFileSync(file))]));
manifest.runtimeAggregate = sha(runtimeFiles.map(file => `${file}:${manifest.runtimeFiles[file]}\n`).join(''));
manifest.uiFiles = Object.fromEntries([
    'modules/App.js',
    'index.html',
    'sw.js',
    'BUILD_PROFILE.json',
    'CHANGELOG.md',
    'app.css',
    'modules/rewrite-training.css',
    'privacy.html',
    'manifest.webmanifest'
].map(file => [file, sha(fs.readFileSync(file))]));
write('RELEASE_MANIFEST.json', JSON.stringify(manifest, null, 2) + '\n');

console.log(
    `Finalized ${manifest.milestone}: build ${manifest.build}, Engine ${manifest.engineVersion}, `
    + `${runtimeFiles.length} runtime files, ${shell.length} required offline entries.`
);
