// Run with ROOT pointing at an unmodified 1189 checkout.
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {createSharedEngine}=await import(resolve(process.env.ROOT,'rewrite-engine/shared-host.mjs'));
const {handLiftDefaults}=await import(resolve(process.env.ROOT,'rewrite-engine/hand-program.mjs'));
const fixtures={};
for(const [name,kind] of [['hand',null],['single',0],['coach',2]]){
    let i=0,clock=Date.parse('2026-12-29T17:00:00Z');
    const engine=await createSharedEngine({today:'2026-12-29',newId:()=>name+'-'+(++i),now:()=>clock+=200});
    const call=async(m,a)=>JSON.parse(await engine.call(m,JSON.stringify(a??null)));
    const saved=kind===null?await call('saveHandProgram',{name:'Written program',goal:'size',weeks:3,deload:false,
        days:[{label:'A',lifts:['barbell_bench','leg_extension','machine-curl'].map(id=>handLiftDefaults(id))}]}):
        await call('createPlanFromDraft',{state:{kind,goal:0,exp:1,split:'upper_lower',days:4,len:90,mus:{}},adv:{equipment:'full',blockWeeks:4}});
    assert.ok(saved.saved,JSON.stringify(saved.result).slice(0,350));
    const weeks=(await call('planWeeks')).result.weeks;
    assert.ok(weeks.length);
    fixtures[name]={weeks:weeks.length,display:createHash('sha256').update(JSON.stringify(weeks.map(w=>w.days.map(d=>d.preview.map(x=>[x.slotId,x.exerciseId,x.dose]))))).digest('hex'),
        save:gzipSync(JSON.stringify(saved.saved)).toString('base64')};
    console.log(name,weeks.length,fixtures[name].save.length);
}
writeFileSync(new URL('other-saves.json',import.meta.url),JSON.stringify(fixtures,null,2)+'\n');
