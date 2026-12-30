// A color name nobody defines falls back to whatever is around it: error words
// were a dark red in dark themes, or plain. Every name used has to exist.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const root=new URL('../',import.meta.url),dirs=['','adapters/','boards/','boards/logic/','layouts/','screens/'];
const files=dirs.flatMap(d=>readdirSync(new URL(d,root)).filter(f=>/\.(js|css)$/.test(f)).map(f=>[d+f,readFileSync(new URL(d+f,root),'utf8')]));
// From the prototype, without a color yet: --dis and --gold keep the words' own color, --shadow draws none.
const known=new Set(['--dis','--gold','--shadow','--oscl']);
test('every color name in use is defined',()=>{
    const all=files.map(f=>f[1]).join('\n').replace(/var\(--[\w-]+\s*,/g,''),defined=new Set([...all.matchAll(/(--[\w-]+)["']?\s*[:,\]]/g)].map(m=>m[1]));
    const missing=new Set();
    for(const [name,text] of files)for(const [,v,fallback] of text.matchAll(/var\((--[\w-]+)(,\s*var\()?/g))if(!fallback&&!defined.has(v)&&!v.startsWith('--pi-m3')&&!known.has(v))missing.add(v+' in '+name);
    assert.deepEqual([...missing],[]);
});
