// Rules every workspace replacement must pass, whatever stores it: the web
// app's IndexedDB store and the shared engine host that the native app runs.
// Throws an error with a code when the replacement would change a receipt
// that only a separately reviewed operation may change.
import {verifyLibraryMaterialization,verifyInitialTransferAssemblyReceipt} from './legacy-library-stage.mjs';
import {verifyBrowserEngineAuthority} from './browser-engine-authority.mjs';
const fail=code=>{throw Object.assign(new Error(code),{code});};
export async function reviewWorkspaceReplacement(prior,next,restoring=false){
        // A reviewed restore on a device that started with this app may bring
        // another device's records and receipts, or this device's own from
        // before that. The device's authority itself never changes.
        const adopting=restoring&&prior.engineAuthority?.kind==='fresh'&&prior.initialTransferAssembly===undefined&&
            JSON.stringify(prior.engineAuthority)===JSON.stringify(next.engineAuthority)&&
            await verifyBrowserEngineAuthority(next);
        if(!adopting&&JSON.stringify(prior.freshBackupAdoption)!==JSON.stringify(next.freshBackupAdoption))
            fail('BACKUP_ADOPTION_RECEIPT_IMMUTABLE');
        const oldMigration=prior.legacyLibraryMaterialization;
        const newMigration=next.legacyLibraryMaterialization;
        if(!restoring&&oldMigration!==undefined){
            if(JSON.stringify(oldMigration)!==JSON.stringify(newMigration)||
                JSON.stringify(prior.legacyLibraryStage)!==JSON.stringify(next.legacyLibraryStage))
                fail('MATERIALIZED_LIBRARY_ARCHIVE_IMMUTABLE');
        }else if(newMigration!==undefined&&!await verifyLibraryMaterialization(next))
            fail('INVALID_LIBRARY_MATERIALIZATION_RECEIPT');
        // The exact reviewed initial assembly may only be installed by the
        // dedicated empty-store transaction below; retain its provenance.
        const oldAssembly=prior.initialTransferAssembly,newAssembly=next.initialTransferAssembly;
        if(oldAssembly!==undefined&&JSON.stringify(oldAssembly)!==JSON.stringify(newAssembly))
            fail('INITIAL_TRANSFER_ASSEMBLY_IMMUTABLE');
        if(newAssembly!==undefined&&oldAssembly===undefined&&!adopting)
            fail('INVALID_INITIAL_TRANSFER_ASSEMBLY_ASSIGNMENT');
        const oldAuthority=prior.engineAuthority,newAuthority=next.engineAuthority;
        if(oldAssembly!==undefined&&oldAuthority===undefined){
            // Inactive initial transfers are not a training workspace.
            // The sole permitted CAS is the exact authority assignment;
            // all other writes require discard and a fresh reviewed save.
            const {revision:nextRevision,engineAuthority:assigned,...nextBase}=next;
            const {revision:priorRevision,...priorBase}=prior;
            if(restoring||!assigned||!await verifyInitialTransferAssemblyReceipt(prior)||
                JSON.stringify(priorBase)!==JSON.stringify(nextBase))
                fail('INACTIVE_INITIAL_TRANSFER_WRITE_LOCK');
        }
        // Once assigned, even a restore cannot silently erase or replace
        // this device's owner. Cross-device adoption is a separate review.
        if(oldAuthority!==undefined){
            if(JSON.stringify(oldAuthority)!==JSON.stringify(newAuthority)||
                (!adopting&&(JSON.stringify(oldMigration)!==JSON.stringify(newMigration)||
                JSON.stringify(prior.legacyLibraryStage)!==JSON.stringify(next.legacyLibraryStage))))
                fail('ENGINE_AUTHORITY_RECEIPT_IMMUTABLE');
        }else if(newAuthority!==undefined){
            if(restoring||newAuthority.kind==='fresh'||!await verifyBrowserEngineAuthority(next))fail('INVALID_ENGINE_AUTHORITY_ASSIGNMENT');
        }
}
