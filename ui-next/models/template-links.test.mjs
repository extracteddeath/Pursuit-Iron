// A template row opens the builder with that template. The rows once linked to
// the plain builder, so every template made whatever program was drafted last.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('each template row carries its own link on phones and wide screens',()=>{
    assert.match(read('adapters/ProgramLibrary.js'),/tpl:TPL\.filter\([^\n]*href:'Builder\.dc\.html\?split='\+t\[0\]/);
    for(const board of ['ProgramLibrary','ProgramLibraryTablet']){
        const s=read('boards/'+board+'.js'),i=s.indexOf('L(g(c,"tpl"))');assert.ok(i>0,board);
        const row=s.slice(i,s.indexOf('X(c,"p",it)',i));
        assert.match(row,/onClick:D\(c,g\(c,"p"\)\?\.\["href"\]\)/,board);assert.doesNotMatch(row,/N\(c,/,board);
    }
});
