import {ENGINE_AUTHORITY_FENCE_KEY,inspectExistingEngineWorkspace} from '../modules/app-storage-ownership.js';
import {resolveBrowserEngineAuthority} from './browser-engine-authority.mjs';
import {openBrowserWorkspaceStore} from './browser-workspace-store.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';

const refused=(reason)=>({status:'rewrite_bootstrap_unresolved',reason,allowLegacy:false,allowRewrite:false});
// A separate production entry point can open this controller only after
// owning the origin lease. No new database, initialization, legacy fallback,
// migration command or caller-supplied calculation engine on this route.
export async function openAuthorizedRewriteTraining({storage,indexedDB,ownership}={}){
    let store;
    try{
        if(typeof ownership?.require!=='function'||typeof ownership?.writable!=='function')
            return refused('ENGINE_AUTHORITY_LEASE_REQUIRED');
        ownership.require();
        if(!ownership.writable())return refused('ENGINE_AUTHORITY_LEASE_REQUIRED');
        const marker=storage.getItem(ENGINE_AUTHORITY_FENCE_KEY);
        if(marker===null)return refused('ENGINE_AUTHORITY_FENCE_MISSING');
        const source=storage.getItem('wpb:v1'),live=storage.getItem('wpb:live');
        // Compare exact already-validated bytes at transaction boundaries.
        // No legacy parsing, hashing or prescription calculation per set.
        const guard=()=>{try{return storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===marker&&
            storage.getItem('wpb:v1')===source&&storage.getItem('wpb:live')===live;}
            catch{return false;}};
        const existing=await inspectExistingEngineWorkspace(indexedDB);
        if(!existing||!guard())return refused('ENGINE_AUTHORITY_WORKSPACE_MISSING_OR_CHANGED');
        store=await openBrowserWorkspaceStore({indexedDB,ownership,authorityGuard:guard});
        const workspace=await store.read(),authority=await resolveBrowserEngineAuthority(workspace,storage,ownership);
        if(authority.status!=='rewrite_authority_ready'||!guard()){
            store.close();return refused(authority.reason??'ENGINE_AUTHORITY_CHANGED_DURING_STARTUP');
        }
        const controller=createBrowserTrainingController(store);
        return {status:'rewrite_bootstrap_ready',allowLegacy:false,allowRewrite:true,
            selectedPlanId:workspace.legacyLibraryMaterialization.selectedPlanId,
            controller,close:()=>store.close()};
    }catch(error){store?.close();return refused(error?.code??error?.message??'REWRITE_BOOTSTRAP_FAILED');}
}
