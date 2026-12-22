import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import * as domain from '../modules/training-domain.js';

const root = path.resolve(new URL('../', import.meta.url).pathname);
const out = path.resolve(process.argv[2] || path.join(root, '../pursuit-iron-engine'));
if (out === root || root.startsWith(out + path.sep) || out.startsWith(root + path.sep))
    throw new Error('Choose an output directory outside the application repository.');
if (fs.existsSync(out) && fs.readdirSync(out).length)
    throw new Error('Choose an empty output directory; stale snapshot files must not survive an export.');
const write = (file, bytes) => {
    fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
    fs.writeFileSync(path.join(out, file), bytes);
};
const copy = (file, target = file) => write(target, fs.readFileSync(path.join(root, file)));
const walk = directory => fs.readdirSync(path.join(root, directory), { withFileTypes: true }).flatMap(entry => {
    const file = path.posix.join(directory, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
});
// The canonical catalog can import a shared rewrite-engine definition
// (catalog-revision.mjs); such files join the closure only when reached.
const moduleFiles = [...walk('modules').filter(f => f.endsWith('.js')),
    ...walk('rewrite-engine').filter(f => f.endsWith('.mjs') && !f.endsWith('.test.mjs'))];
const moduleSet = new Set(moduleFiles);
const engineRoot = 'modules/engine-api.js';
function resolveRelative(from, specifier) {
    if (!specifier.startsWith('.')) return null;
    let resolved = path.posix.normalize(path.posix.join(path.posix.dirname(from), specifier));
    if (!path.posix.extname(resolved)) resolved += '.js';
    return moduleSet.has(resolved) ? resolved : null;
}
function dependencies(file) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    const specs = [];
    for (const match of source.matchAll(/(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g)) specs.push(match[1]);
    for (const match of source.matchAll(/(?:^|\n)\s*(?:import|export)\s+[^;]*?\s+from\s+['"]([^'"]+)['"]/g)) specs.push(match[1]);
    for (const match of source.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) specs.push(match[1]);
    return [...new Set(specs.map(specifier => resolveRelative(file, specifier)).filter(Boolean))];
}
const runtimeSet = new Set();
const stack = [engineRoot];
while (stack.length) {
    const file = stack.pop();
    if (runtimeSet.has(file)) continue;
    if (!moduleSet.has(file)) throw new Error('Missing canonical engine module: ' + file);
    runtimeSet.add(file);
    for (const dependency of dependencies(file)) stack.push(dependency);
}
const runtime = [...runtimeSet].sort();
for (const file of runtime) copy(file);
for (const file of walk('modules').filter(f => f.endsWith('.d.ts') && runtimeSet.has(f.replace(/\.d\.ts$/, '.js')))) copy(file);

write('index.js', "export * from './modules/engine-api.js';\n");
for (const file of ['ENGINE_ARCHITECTURE.md', 'RELEASE_MANIFEST.json', 'BUILD_PROFILE.json']) copy(file);
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'RELEASE_MANIFEST.json')));
// The production optimization lifecycle regression exercises pure application
// domain review and session tools through dynamic imports. Export these exact
// production modules as audit support, not a second public engine entry point.
// Keep the canonical engine API closure unchanged and check every additional
// dependency against the certified release identity.
// Build 1124 ships the bundle, so the release lists bundle chunks, not source
// modules. A source module is then certified through the bundle's own record
// (modules/bundle/manifest.json): it must be a bundle input, and the inputs'
// aggregate must match the sources as they are now (the bundle is not stale,
// which verify-release also enforces).
const bundleManifestPath = path.join(root, 'modules/bundle/manifest.json');
const bundleManifest = fs.existsSync(bundleManifestPath) ? JSON.parse(fs.readFileSync(bundleManifestPath)) : null;
let bundleInputsCurrent = null;
function bundleCertified(file) {
    if (!bundleManifest?.inputList?.includes(file)) return false;
    if (bundleInputsCurrent === null) {
        const sha = value => crypto.createHash('sha256').update(value).digest('hex');
        const listed = [...bundleManifest.inputList].sort();
        bundleInputsCurrent = listed.every(f => fs.existsSync(path.join(root, f))) &&
            sha(listed.map(f => `${f}:${sha(fs.readFileSync(path.join(root, f)))}\n`).join('')) === bundleManifest.inputs?.aggregate;
    }
    return bundleInputsCurrent;
}
const verificationSupport = new Set();
const supportStack = ['modules/program-review.js', 'modules/session-tools.js'];
while (supportStack.length) {
    const file = supportStack.pop();
    if (runtimeSet.has(file) || verificationSupport.has(file)) continue;
    if (!moduleSet.has(file)) throw new Error('Missing optimization audit dependency: ' + file);
    const bytes = fs.readFileSync(path.join(root, file));
    if (file === 'modules/App.js' || /from\s*['"](?:react|react\/|lucide-react)/.test(bytes.toString()))
        throw new Error('UI source cannot be included in the headless audit: ' + file);
    const digest = crypto.createHash('sha256').update(bytes).digest('hex');
    // A module production no longer ships (the original app's helpers since
    // build 1125) has no runtime to diverge from: the export carries its source.
    const shipped = file in manifest.runtimeFiles || !!bundleManifest?.inputList?.includes(file);
    if (shipped && digest !== manifest.runtimeFiles[file] && !bundleCertified(file))
        throw new Error('Optimization audit dependency does not match certified runtime: ' + file);
    verificationSupport.add(file);
    write(file, bytes);
    supportStack.push(...dependencies(file));
}

const coverage = {
    schemaVersion: 2,
    release: { milestone: manifest.milestone, build: manifest.build, engineVersion: manifest.engineVersion },
    sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
    sourceWorkingTree: execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim() ? 'modified' : 'clean',
    engineModules: runtime.filter(f => f.startsWith('modules/next-engine/')).map(f => path.basename(f)).sort(),
    canonicalRuntimeFiles: runtime.sort(),
    verificationSupportFiles: [...verificationSupport].sort(),
    domainExports: Object.keys(domain).sort(),
    entryRoot: engineRoot,
    boundary: 'Canonical engine dependencies are copied byte for byte from the single engine-api root. engine-shell remains a transitive compatibility surface, not a second authority. No declarations are extracted from App.js, and UI/reference source is not bundled. Pure production optimization/session audit support is separately identified and release-hash verified. Application parity is verified before artifact publication.'
};
write('coverage.json', JSON.stringify(coverage, null, 2) + '\n');
const suites = [];
const portable = new Map();
for (const file of fs.readdirSync(path.join(root, 'verification'))) {
    if (!file.endsWith('.mjs')) continue;
    const text = fs.readFileSync(path.join(root, 'verification', file), 'utf8');
    const productionImports = [...text.matchAll(/(?:from\s*|import\s*)['"]\.\.\/modules\/([^'"]+\.js)['"]/g)]
        .map(match => 'modules/' + match[1]);
    const importsOutsideEngine = productionImports.some(moduleFile => !runtimeSet.has(moduleFile) && !verificationSupport.has(moduleFile));
    // Standalone exports contain canonical engine modules, not application scripts.
    // Source-only UI tests can have no filesystem calls themselves yet import
    // scripts/audit-ui-style-ownership.mjs (not part of this package).
    const nonPortableImports = [...text.matchAll(/(?:from\s*|import\s*)['"](\.\.\/[^'"]+)['"]/g)]
        .some(match => !match[1].startsWith('../modules/') && match[1] !== '../index.js');
    if (/browser|import-loader|production-source/.test(file)
        || /productionSource|puppeteer|readFileSync|\bfs\./.test(text)
        || importsOutsideEngine || nonPortableImports) {
        continue;
    }
    portable.set(file, text);
}
// A portable file can still import a sibling verification helper that is not
// portable (for example contract-registry.mjs reads the repository). Drop such
// files until every sibling import resolves inside the export.
const siblingImports = text => [...text.matchAll(/(?:from\s*|import\s*)['"]\.\/([^'"]+\.mjs)['"]/g)].map(match => match[1]);
for (let changed = true; changed;) {
    changed = false;
    for (const [file, text] of portable)
        if (siblingImports(text).some(sibling => !portable.has(sibling))) { portable.delete(file); changed = true; }
}
for (const [file, text] of [...portable].sort(([a], [b]) => a.localeCompare(b))) {
    write('verification/' + file, text);
    if (/-(test|matrix)\.mjs$/.test(file) || file === 'm198-creation-audit.mjs') suites.push(file);
}
if (!suites.includes('program-refresh-review-test.mjs')) throw new Error('Optimization lifecycle regression must remain in the independent audit.');
write('scripts/audit.mjs', `import {execFileSync} from 'node:child_process';\nimport {fileURLToPath} from 'node:url';\nconst root=fileURLToPath(new URL('../',import.meta.url));\nconst suites=${JSON.stringify(suites.sort())};\nexecFileSync(process.execPath,['scripts/verify-snapshot.mjs','--runtime-only'],{cwd:root,stdio:'inherit'});\nfor(const suite of suites)execFileSync(process.execPath,['verification/'+suite,'--standalone-engine-export'],{cwd:root,stdio:'inherit'});\nconsole.log('PASS canonical standalone engine: '+suites.length+' semantic suites.');\n`);
copy('engine-lab/verify-snapshot.mjs', 'scripts/verify-snapshot.mjs');
copy('engine-lab/example.mjs', 'examples/generate.mjs');
copy('engine-lab/PACKAGE_README.md', 'README.md');
write('package.json', JSON.stringify({ name: 'pursuit-iron-engine', version: manifest.engineVersion, private: true, type: 'module', engines: { node: '>=22' }, exports: { '.': './index.js', './shell': './modules/engine-shell.js', './engine/*': './modules/next-engine/*' }, scripts: { test: 'node scripts/audit.mjs', example: 'node examples/generate.mjs', verify: 'node scripts/verify-snapshot.mjs' } }, null, 2) + '\n');
const files = {};
function hashTree(dir = '') {
    for (const entry of fs.readdirSync(path.join(out, dir), { withFileTypes: true })) {
        const file = path.posix.join(dir, entry.name);
        if (entry.isDirectory()) hashTree(file);
        else if (file !== 'snapshot.json') files[file] = crypto.createHash('sha256').update(fs.readFileSync(path.join(out, file))).digest('hex');
    }
}
hashTree();
write('snapshot.json', JSON.stringify({ schemaVersion: 2, files }, null, 2) + '\n');
console.log(JSON.stringify({ output: out, engineModules: coverage.engineModules.length, canonicalRuntimeFiles: runtime.length, domainExports: coverage.domainExports.length, semanticSuites: suites.length, extractedDeclarations: 0 }));
