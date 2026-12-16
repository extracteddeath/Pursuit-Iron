// Explicit local-only provisioning. The approved descriptor must arrive
// through an independent trusted operator channel, never from the worker.
// A preflight digest and worker handshake do not pin the bytes of a
// subsequent register() fetch: the provisioning origin must be trusted
// and serve immutable script bytes. Production provisioning is not enabled.
export async function installTrustedRehearsalRouter(approval){
    const refuse=reason=>({status:'router_provision_refused',reason});
    try{
        if(approval?.schema!==1||approval.kind!=='isolated-router-provision'||approval.publishAllowed!==false||
            approval.origin!==location.origin||location.protocol!=='http:'||
            !['localhost','127.0.0.1','[::1]'].includes(location.hostname)||
            approval.scope!=='/__rc_route__/'||approval.scriptPath!=='/__rc_route__/worker.js'||
            !/^[a-f0-9]{64}$/.test(approval.trustId??'')||!/^[a-f0-9]{64}$/.test(approval.scriptDigest??''))
            return refuse('EXACT_LOCAL_ROUTER_APPROVAL_REQUIRED');
        const sw=navigator.serviceWorker,scope=location.origin+approval.scope,url=location.origin+approval.scriptPath;
        const describe=worker=>new Promise((resolve,reject)=>{
            const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();reject(Error('ROUTER_DESCRIBE_TIMEOUT'));},10000);
            channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};
            worker.postMessage({type:'RC_ROUTER_PROVISION_DESCRIBE'},[channel.port2]);
        });
        const exact=async worker=>{
            if(!worker||worker.state!=='activated'||worker.scriptURL!==url)return false;
            const d=await describe(worker);
            return d?.trustId===approval.trustId&&d.scope===scope&&d.origin===approval.origin&&d.publishAllowed===false;
        };
        const committed=()=>{
            localStorage.setItem('iron:isolated-router-approval-v1',JSON.stringify(approval));
        };
        const saved=localStorage.getItem('iron:isolated-router-approval-v1');
        if(saved!==null){
            const prior=JSON.parse(saved);
            if(prior?.trustId!==approval.trustId||prior.scriptDigest!==approval.scriptDigest||
                prior.origin!==approval.origin||prior.scope!==approval.scope||prior.scriptPath!==approval.scriptPath)
                return refuse('PERSISTED_ROUTER_TRUST_CONFLICT');
        }
        const existing=await sw.getRegistration(scope);
        if(existing?.scope===scope){
            if(existing.installing||existing.waiting||!await exact(existing.active))return refuse('EXISTING_ROUTER_TRUST_CONFLICT');
            committed();
            return {status:'router_provisioned',trustId:approval.trustId,alreadyInstalled:true};
        }
        const response=await fetch(url,{cache:'no-store',redirect:'error',credentials:'same-origin',mode:'same-origin',headers:{'x-iron-router-provision':'digest-only-v1'}});
        if(!response.ok||response.redirected)return refuse('ROUTER_SCRIPT_UNAVAILABLE');
        const bytes=await response.arrayBuffer();
        const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
        if(digest!==approval.scriptDigest)return refuse('ROUTER_SCRIPT_DIGEST_MISMATCH');
        const registration=await sw.register(url,{scope,updateViaCache:'none'});
        if(registration.scope!==scope)return refuse('ROUTER_SCOPE_MISMATCH');
        if(registration.active?.state!=='activated'){
            const worker=registration.installing??registration.waiting??registration.active;
            if(!worker)return refuse('ROUTER_INSTALLATION_MISSING');
            await new Promise((resolve,reject)=>{
                const finish=()=>{clearTimeout(timer);worker.removeEventListener('statechange',check);};
                const check=()=>{if(worker.state==='activated'){finish();resolve();}
                    else if(worker.state==='redundant'){finish();reject(Error('ROUTER_INSTALLATION_REFUSED'));}};
                const timer=setTimeout(()=>{finish();reject(Error('ROUTER_INSTALLATION_TIMEOUT'));},20000);
                worker.addEventListener('statechange',check);check();
            });
        }
        if(!await exact(registration.active))return refuse('INSTALLED_ROUTER_TRUST_CONFLICT');
        committed();
        return {status:'router_provisioned',trustId:approval.trustId,alreadyInstalled:false};
    }catch(error){return refuse(error?.message??'ROUTER_PROVISION_FAILED');}
}
