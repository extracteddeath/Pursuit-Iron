// Read-only transfer adapter. The current storage lease owns every source read.
// Presentation receives reviewed data and never opens or modifies training storage.
import { appStorageOwnership } from './app-storage-ownership.js';
export async function readInventory(){
    const {reviewInitialLegacyTransfer}=await import('../rewrite-engine/legacy-app-source.mjs');
    return reviewInitialLegacyTransfer(globalThis.localStorage,{ownership:appStorageOwnership});
}
export async function readContinuousSource(request){
    const {reviewInitialContinuousSource}=await import('../rewrite-engine/legacy-continuous-transfer.mjs');
    const {EXERCISES}=await import('./engine-api.js');
    return reviewInitialContinuousSource(globalThis.localStorage,{...request,ownership:appStorageOwnership,baseCatalog:EXERCISES});
}
export async function readProgramming(request){
    const {reviewInitialTransferProgramming}=await import('../rewrite-engine/legacy-app-source.mjs');
    const {EXERCISES}=await import('./engine-api.js');
    return reviewInitialTransferProgramming(globalThis.localStorage,{...request,ownership:appStorageOwnership,baseCatalog:EXERCISES});
}
export async function readContinuity(request){
    const {reviewInitialTransferContinuity}=await import('../rewrite-engine/legacy-library-stage.mjs');
    const {EXERCISES}=await import('./engine-api.js');
    return reviewInitialTransferContinuity(globalThis.localStorage,{...request,ownership:appStorageOwnership,baseCatalog:EXERCISES});
}
