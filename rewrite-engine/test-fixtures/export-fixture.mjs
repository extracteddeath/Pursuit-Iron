// Dev-only CLI: create a new synthetic fixture file, never write to app storage.
import {writeFile} from 'node:fs/promises';
import {runAdvancedCustomJourney,ADVANCED_CUSTOM_SCENARIOS} from './advanced-custom.mjs';
import {runTerminalPeakJourney} from './terminal-peak.mjs';
import {runStandaloneRemovalJourney,REMOVAL_SCENARIOS} from './standalone-removal.mjs';
import {pathToFileURL} from 'node:url';

export async function buildAcceptanceFixture(scenario,stage){
    if(typeof stage!=='string'||!stage)throw Error('A concrete fixture stage is required');
    const result=scenario==='terminal_peak'?await runTerminalPeakJourney({stopAt:stage}):
        ADVANCED_CUSTOM_SCENARIOS.includes(scenario)?await runAdvancedCustomJourney(scenario,{stopAt:stage}):
        REMOVAL_SCENARIOS.includes(scenario)?await runStandaloneRemovalJourney(scenario.slice('removal_'.length),{stopAt:stage}):null;
    if(result?.synthetic!==true||result.stage!==stage||result.scenario!==scenario)
        throw Error('Fixture stage did not complete; no fixture exported');
    return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const [scenario,stage,path,...rest]=process.argv.slice(2);
    if(!scenario||!stage||!path||rest.length||!path.endsWith('.json'))throw Error('Usage: node rewrite-engine/test-fixtures/export-fixture.mjs SCENARIO STAGE NEW_FILE.json');
    const fixture=await buildAcceptanceFixture(scenario,stage);
    await writeFile(path,JSON.stringify(fixture,null,2)+'\n',{flag:'wx'});
    console.log('M3E_SYNTHETIC_FIXTURE_EXPORTED',JSON.stringify({scenario,stage,completedWorkouts:fixture.workspace.finishedWorkouts?.length??0,
        workspaceFingerprint:fixture.workspaceFingerprint,path}));
}
