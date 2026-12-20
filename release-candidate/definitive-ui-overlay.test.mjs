import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {allowedUiPath,definitiveRuntimeFiles,overlayDefinitiveEntry} from './definitive-ui-overlay.mjs';
test('actual definitive package closure includes registered boards and fonts, excludes demo, refuses missing runtime assets',()=>{
    const tracked=new Set(execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean));
    const html=readFileSync('index.html','utf8'),files=definitiveRuntimeFiles(html,tracked);
    for(const p of ['ui-next/mount.mjs','ui-next/tokens.json','ui-next/boards/Data.js','ui-next/boards/DataTablet.css',
        'ui-next/boards/Onboarding.js','ui-next/fonts/roboto-flex-latin-standard-normal.woff2'])assert.ok(files.includes(p),p);
    for(const p of ['ui-next/dev.mjs','ui-next/tools/boards.mjs','ui-next/boards/logic/Data.js','ui-next/fixtures/screen-ready.json',
        'ui-next/shared-fixtures/cp5-block2_draft.json.gz','ui-next/models/models.test.mjs']){
        assert.equal(allowedUiPath(p),false,p);assert.ok(!files.includes(p),p);
    }
    for(const p of ['ui-next/boards/DataTablet.css','ui-next/fonts/roboto-flex-latin-standard-normal.woff2']){
        const incomplete=new Set(tracked);incomplete.delete(p);
        assert.throws(()=>definitiveRuntimeFiles(html,incomplete),/DEFINITIVE_(BOARD|CSS)_ASSET_REQUIRED/);
    }
    const noTokens=new Set(tracked);noTokens.delete('ui-next/tokens.json');
    assert.throws(()=>definitiveRuntimeFiles(html,noTokens),/DEFINITIVE_RUNTIME_REQUIRED:ui-next\/tokens.json/);
    assert.equal(allowedUiPath('ui-next/fixtures/other.json'),false);
    const temp=mkdtempSync(join(tmpdir(),'iron-definitive-overlay-'));
    try{
        const source='rewrite-engine/browser-training-entry.mjs',canonical=readFileSync(source,'utf8');
        mkdirSync(join(temp,'rewrite-engine'));writeFileSync(join(temp,source),canonical);
        overlayDefinitiveEntry(temp);
        const copied=readFileSync(join(temp,source),'utf8');
        assert.match(copied,/nextElement\(\{session,initial,builderDraftStore,builderDraftScope:route\.builderDraftScope,storage\}\)/);
        assert.match(copied,/openFencedRewriteRoute/);
        assert.equal(readFileSync(source,'utf8'),canonical);
        assert.throws(()=>overlayDefinitiveEntry(temp),/DEFINITIVE_ENTRY_ANCHOR_CHANGED/);
    }finally{rmSync(temp,{recursive:true,force:true});}
    console.log('IRON_DEFINITIVE_RUNTIME_SCOPE',JSON.stringify({actualRegistry:true,uiFiles:files.filter(allowedUiPath).length,
        missingTabletRefused:true,missingFontRefused:true,noDemo:true,canonicalEntryUnchanged:true}));
});
