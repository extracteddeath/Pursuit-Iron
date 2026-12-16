import test from 'node:test';
import assert from 'node:assert/strict';
import {definitiveBootReady} from './definitive-boot-evidence.mjs';
const ready={status:'training_screen_selection_required',workspaceRevision:0,library:[]};
function fixture({route='Main',nodes=[],error='',kit=true,board=null,boardCss=true,hasShell=true}={}){
    const main={textContent:error,querySelector:s=>nodes.includes(s)?{}:null};
    const shell={dataset:{route},querySelector:s=>s==='.nx-main'?main:null};
    return {
        querySelector:s=>s==='[data-isolated-definitive-shell] [data-ui-next]'&&hasShell?shell:null,
        querySelectorAll:s=>s==='link[data-ui-next-kit]'?['./fonts/roboto-flex.css','./kit.css','./palettes.css'].map(path=>({dataset:{uiNextKit:path},sheet:kit?{}:null})):
            s==='link[data-board]'&&board?[{dataset:{board},sheet:boardCss?{}:null}]:[]
    };
}
test('definitive health refuses shell-only, errors, stale screen and unloaded styles',()=>{
    const fresh={nodes:['.b-Onboarding'],board:'Onboarding'};
    assert.equal(definitiveBootReady(fixture(fresh),ready),true);
    assert.equal(definitiveBootReady(fixture({nodes:['.b-OnboardingTablet'],board:'OnboardingTablet'}),ready),true);
    for(const patch of [{nodes:[]},{error:'This screen failed to render: invalid'},{kit:false},{boardCss:false},{hasShell:false},{route:'Data'}])
        assert.equal(definitiveBootReady(fixture({...fresh,...patch}),ready),false);
    assert.equal(definitiveBootReady(fixture(fresh),{...ready,status:'training_screen_unresolved'}),false);
    const selected={...ready,status:'training_screen_ready',library:[{id:'plan'}]};
    const today={nodes:['header.nx-top','main.nx-scroll','[data-today-hero]']};
    assert.equal(definitiveBootReady(fixture(today),selected),true);
    assert.equal(definitiveBootReady(fixture({nodes:['header.nx-top','main.nx-scroll']}),selected),false);
    assert.equal(definitiveBootReady(fixture({nodes:['header.nx-top','main.nx-scroll','.nx-hero button']}),{...ready,library:[{id:'plan'}]}),true);
    const active={...selected,view:{activeWorkout:{id:'workout'}}};
    assert.equal(definitiveBootReady(fixture({route:'Workout',nodes:['.b-Workout'],board:'Workout'}),active),true);
    assert.equal(definitiveBootReady(fixture(today),active),false);
    // The exact function is embedded into the signed generated bootstrap.
    const embedded=Function('return ('+definitiveBootReady.toString()+')')();
    assert.equal(embedded(fixture(fresh),ready),true);
    console.log('IRON_DEFINITIVE_BOOT_EVIDENCE',JSON.stringify({fresh:true,tablet:true,today:true,selection:true,active:true,
        shellOnlyRefused:true,errorRefused:true,unloadedStyleRefused:true,unresolvedRefused:true,serializedPredicate:true}));
});
