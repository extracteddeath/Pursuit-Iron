import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(new URL('../', import.meta.url).pathname);
const modulesRoot = path.join(root, 'modules');

function walk(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const full = path.join(directory, entry.name);
        return entry.isDirectory() ? walk(full) : [full];
    });
}

const moduleFiles = walk(modulesRoot)
    .filter(file => file.endsWith('.js'))
    .map(file => path.relative(root, file).split(path.sep).join('/'))
    .sort();
const moduleSet = new Set(moduleFiles);

function resolveRelative(from, specifier) {
    if (!specifier.startsWith('.'))
        return null;
    let resolved = path.posix.normalize(path.posix.join(path.posix.dirname(from), specifier));
    if (!path.posix.extname(resolved))
        resolved += '.js';
    return moduleSet.has(resolved) ? resolved : null;
}

function dependencies(file) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    const specs = [];
    // Bundle chunks are minified (import{a}from"./chunk.js"), so whitespace is optional.
    for (const match of source.matchAll(/(?:^|[\n;}])\s*import\s*['"]([^'"]+)['"]/g))
        specs.push(match[1]);
    for (const match of source.matchAll(/(?:^|[\n;}])\s*(?:import|export)\s*[^;'"]*?\bfrom\s*['"]([^'"]+)['"]/g))
        specs.push(match[1]);
    for (const match of source.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g))
        specs.push(match[1]);
    // A module-worker entry is executable production code loaded through a URL, not an import.
    // Bundled code resolves the worker against globalThis.__pursuitRoot when set.
    for (const match of source.matchAll(/\bnew\s+Worker\s*\(\s*new\s+URL\s*\(\s*['"]([^'"]+)['"]\s*,\s*(?:import\.meta\.url|globalThis\.__pursuitRoot\s*\?)/g))
        specs.push(match[1]);
    return [...new Set(specs.map(spec => resolveRelative(file, spec)).filter(Boolean))];
}

const graph = new Map(moduleFiles.map(file => [file, dependencies(file)]));
const reachable = new Set();
// Production loads modules/bundle/main.js (built from modules/main.js); both are roots.
const stack = ['modules/main.js', ...(moduleSet.has('modules/bundle/main.js') ? ['modules/bundle/main.js'] : [])];
// Since build 1125 the original app is gone from production. A module is
// still live when the bundle compiles it, or when the shared engine, the new
// design, the engine export, the release scripts or a gate imports it.
// A module none of these reach is dead code and must be deleted.
const bundleManifest = path.join(root, 'modules/bundle/manifest.json');
if (fs.existsSync(bundleManifest))
    stack.push(...JSON.parse(fs.readFileSync(bundleManifest, 'utf8')).inputList.filter(file => moduleSet.has(file)));
for (const dir of ['rewrite-engine', 'ui-next', 'engine-lab', 'scripts', 'native-engine', 'verification'].filter(d => fs.existsSync(path.join(root, d))))
    for (const full of walk(path.join(root, dir)).filter(f => /\.m?js$/.test(f) && !f.includes(`${path.sep}node_modules${path.sep}`))) {
        const file = path.relative(root, full).split(path.sep).join('/'), source = fs.readFileSync(full, 'utf8');
        for (const match of source.matchAll(/(?:from\s*|import\s*\(\s*|import\s*|new\s+URL\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
            let resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), match[1]));
            if (!path.posix.extname(resolved)) resolved += '.js';
            if (moduleSet.has(resolved)) stack.push(resolved);
        }
        for (const match of source.matchAll(/['"`](modules\/[\w\/.-]+\.js)['"`]/g))
            if (moduleSet.has(match[1])) stack.push(match[1]);
    }
while (stack.length) {
    const file = stack.pop();
    if (reachable.has(file))
        continue;
    reachable.add(file);
    for (const dependency of graph.get(file) ?? [])
        stack.push(dependency);
}

const orphaned = moduleFiles.filter(file => !reachable.has(file));
assert.deepEqual(orphaned, [], 'Modules no production bundle, engine, tool or gate reaches (dead code, delete it): ' + orphaned.join(', '));

for (const [file, deps] of graph)
    for (const dep of deps)
        assert.ok(moduleSet.has(dep), `${file} imports missing production module ${dep}`);

console.log(`PASS M236 runtime reachability: ${reachable.size}/${moduleFiles.length} modules reachable from production or repository tooling.`);
