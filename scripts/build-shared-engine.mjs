// Bundles the web engine into one script for hosts without a module loader
// (the native Android app's JavaScript engine). Same source files as the web
// app; nothing is copied or ported.
//   node scripts/build-shared-engine.mjs [out.js] [--minify]
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const args=process.argv.slice(2),minify=args.includes('--minify');
const out=args.find(a=>!a.startsWith('--'))??root+'native-engine/dist/pursuit-engine.js';
const prelude=readFileSync(root+'rewrite-engine/shared-host-prelude.js','utf8');
await build({entryPoints:[root+'rewrite-engine/shared-host-entry.mjs'],bundle:true,format:'iife',platform:'neutral',
    target:'es2022',outfile:out,banner:{js:prelude},legalComments:'none',minify,logLevel:'warning',
    // The web app's React and DOM modules are never reached from the engine entry.
    external:[]});
console.log('Shared engine bundle:',out);
