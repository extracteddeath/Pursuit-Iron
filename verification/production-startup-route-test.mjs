import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Exercise the actual shipped orchestration, independently of React and the
// storage adapters. Mounted fresh-profile coverage lives in the Home test.
const main = fs.readFileSync(new URL('../modules/main.js', import.meta.url), 'utf8');
const begin = main.indexOf('async function boot(){');
const end = main.indexOf('function retryBoot()', begin);
assert.ok(begin >= 0 && end > begin, 'production boot function missing');
const bootSource = main.slice(begin,end).replace(/\bimport\(/g,'loadModule(');
async function route({fence=null,legacy=null,live=null,transfer=false,restore=false,decision={status:'incumbent_startup_ready'},rewrite={status:'rewrite_screen_ready',element:'rewrite',close(){}},writable=true,acquireError=null}={}){
    const hits=[], root={render(value){hits.push(['render',value]);}};
    const storage={getItem(key){return {'wpb:engine-authority-v1':fence,'wpb:v1':legacy,'wpb:live':live}[key]??null;}};
    const ownership={require(){hits.push(['require']);},writable(){return writable;},async acquire(){hits.push(['acquire']);if(acquireError)throw acquireError;},async release(){hits.push(['release']);}};
    const context={bootPending:false,root,ENGINE_AUTHORITY_FENCE_KEY:'wpb:engine-authority-v1',localStorage:storage,
        indexedDB:{},navigator:{locks:{}},location:{href:'https://example.invalid/',reload(){hits.push(['reload']);}},
        history:{replaceState(){hits.push(['replaceState']);}},addEventListener(){},URL,React:{StrictMode:'strict'},
        appStorageOwnership:ownership,transferReviewRequested:()=>transfer,originalRestoreRequested:()=>restore,
        async assertEmptyOriginalDestination(){hits.push(['assertEmpty']);},
        async reviewIncumbentStartup(){hits.push(['reviewIncumbent']);return decision;},
        async loadModule(path){hits.push(['import',path]);switch(path){
            case './App.js':return {default:'stable-app'};
            case '../rewrite-engine/browser-training-entry.mjs':return {openRewriteScreenRoute:async()=>rewrite};
            case '../rewrite-engine/browser-training-bootstrap.mjs':return {
                initializeFreshRewriteAuthority:async()=>{hits.push(['WRONG_IMPLICIT_REWRITE_INITIALIZATION']);return {status:'fresh_authority_ready'};},
                openExclusiveTransferReview:async()=>({status:'exclusive_transfer_review_ready',close(){}})};
            case './engine-api.js':return {EXERCISES:[]};
            case './backup-restore-panel.js':return {EngineTransferInventory:'inventory'};
            default:throw Error('Unexpected import: '+path);
        }},applyPresentationTheme(){},readPresentationTheme(){},_jsx:(type,props)=>({type,props}),_jsxs:(type,props)=>({type,props}),BootCommit:'commit',OriginalAppRestore:'restore',TransferReviewPage:'transfer',AuthorityRecovery:'recovery',retryBoot(){}};
    await vm.runInNewContext(bootSource+'\nboot()',context);
    return {hits,type:hits.find(x=>x[0]==='render')?.[1].props.children[0]?.type??hits.find(x=>x[0]==='render')?.[1].props.children[0]};
}
for(const [name,params] of [['clean',{}],['legacy',{legacy:'existing'}],['live',{live:'active'}]]){
    const r=await route(params);
    assert.equal(r.type,'stable-app',name+' must render the original app');
    assert.ok(r.hits.some(x=>x[0]==='reviewIncumbent'));
    assert.ok(!r.hits.some(x=>x[0]==='WRONG_IMPLICIT_REWRITE_INITIALIZATION'||x[0]==='reload'));
}
for(const [name,params] of [['missing authority',{decision:{status:'engine_recovery_required',reason:'ENGINE_AUTHORITY_FENCE_MISSING'}}],['no lease',{acquireError:Error('busy')}],['lost authority',{writable:false}]]){
    assert.equal((await route(params)).type,'recovery',name+' must fail closed');
}
const fenced=await route({fence:'existing'});
assert.equal(fenced.type,'rewrite','existing fenced training remains accessible');
assert.ok(!fenced.hits.some(x=>x[0]==='reviewIncumbent'||x[1]==='./App.js'));
const malformed=await route({fence:'malformed',rewrite:{status:'rewrite_screen_unresolved',reason:'INVALID_FENCE'}});
assert.equal(malformed.type,'recovery');
assert.ok(!malformed.hits.some(x=>x[1]==='./App.js'));
assert.equal((await route({restore:true})).type,'restore');
assert.equal((await route({transfer:true})).type,'transfer');
const pending=await route({decision:{status:'initial_transfer_pending'}});
assert.ok(pending.hits.some(x=>x[0]==='reload')&&!pending.hits.some(x=>x[1]==='./App.js'));
console.log('PASS production startup: 11 cases; clean, legacy and live original routes; protected fences, lease refusal, explicit restore/transfer and pending transfer.');
