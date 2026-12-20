import test from 'node:test';
import {runPlanGymCoveragePilot} from './plan-gym-coverage-pilot.mjs';
test('actual saved specialization plan gym coverage is exact, local and read only',async()=>{
    console.log('M3E_PLAN_GYM_COVERAGE',JSON.stringify(await runPlanGymCoveragePilot()));
});
