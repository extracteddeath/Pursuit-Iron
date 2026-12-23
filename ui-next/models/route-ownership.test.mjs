// Every link ui-next can render must lead to a screen ui-next owns, back, or
// a "set in the phone app" notice. An unowned name used to open the classic
// screens inside the new frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolveRoute} from './routes.mjs';

const root=new URL('../',import.meta.url),read=p=>fs.readFileSync(new URL(p,root),'utf8');
const js=d=>fs.readdirSync(new URL(d,root)).filter(f=>f.endsWith('.js')).map(f=>d+f);
const adapters=[...read('adapters/index.js').match(/export const ADAPTERS=\{([^}]*)\}/)[1].matchAll(/(\w+)\s*:/g)].map(m=>m[1]);
const owned=new Set([...adapters,...[...read('app.js').matchAll(/route==='(\w+)'/g)].map(m=>m[1])]);
const boards=new Set(js('boards/').map(f=>f.slice(7,-3).replace(/Tablet$/,'')));
const lands=name=>{const to=resolveRoute(name);return !!to.notice||to.name==='back'||owned.has(to.name);};

test('the owned-route list is read correctly',()=>{
    for(const n of ['Main','Plan','Workout','Coach','CoachManage','OptimizeRefresh','WorkoutPrep'])assert.ok(owned.has(n),n);
    assert.ok(!lands('NoSuchScreen'));
});
test('every link in a rendered board leads to an owned screen',()=>{
    const bad=[];let links=0;
    for(const a of adapters)for(const f of ['boards/'+a+'.js','boards/'+a+'Tablet.js']){
        if(!fs.existsSync(new URL(f,root)))continue;
        // Compiled links are N(c,"Name"); sample data links are "Name.dc.html?…".
        for(const m of read(f).matchAll(/N\(c,"(\w+)"\)|["'](\w+)\.dc\.html/g)){links++;if(!lands(m[1]??m[2]))bad.push(f+' → '+(m[1]??m[2]));}
    }
    assert.ok(links>100,'links were found: '+links);assert.deepEqual([...new Set(bad)],[]);
});
test('every screen name used by adapters, screens and layouts is owned',()=>{
    const bad=[];let names=0;
    for(const f of [...js('adapters/'),...js('screens/'),...js('layouts/'),'app.js']){
        const src=read(f).split('\n').filter(l=>!/^\s*\/\//.test(l)).join('\n');
        // go('Name'), 'Name.dc.html?…', and bare names held in row tables.
        for(const m of src.matchAll(/\bgo\(\s*['"]([A-Z]\w+)['"]|['"`]([A-Z]\w+)\.dc\.html|['"]([A-Z]\w+)['"]/g)){
            const n=m[1]??m[2]??m[3];if(m[3]&&!boards.has(n.replace(/Tablet$/,'')))continue;
            names++;if(!lands(n))bad.push(f+' → '+n);}
    }
    assert.ok(names>50,'names were found: '+names);assert.deepEqual([...new Set(bad)],[]);
});
test('renamed and phone-only screens go where the lifter expects',()=>{
    assert.deepEqual(resolveRoute('CoachPermissions'),{name:'CoachManage',params:{}});
    assert.deepEqual(resolveRoute('Review'),{name:'OptimizeRefresh',params:{optimize:'1'}});
    assert.equal(resolveRoute('TodayTablet').name,'Main');
    assert.equal(resolveRoute('BuilderPolicies').name,'back');
    assert.deepEqual(resolveRoute('Session',{workoutId:'w'}),{name:'Session',params:{workoutId:'w'}});
    assert.match(resolveRoute('Reminders').notice,/phone app/);
});
