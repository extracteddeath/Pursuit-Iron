// Build a local router only from two independently authenticated complete
// packages and an externally supplied public key. The returned descriptor
// is a rehearsal trust decision, never a production key or deployment.
import {readFileSync} from 'node:fs';
import {createPublicKey} from 'node:crypto';
import {join} from 'node:path';
import {verifyPackage,sha256} from './package-integrity.mjs';
import {documentRouterSource} from './document-router-rehearsal.mjs';

export function provisionTrustedRouter({incumbentRoot,candidateRoot,publicKey,origin,sourceCommit,incumbentSourceCommit=sourceCommit,candidateSourceCommit=sourceCommit}){
    const u=new URL(origin);
    if(u.origin!==origin||u.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(u.hostname))
        throw Error('LOCAL_ROUTER_PROVISION_REQUIRED');
    if(!/^[a-f0-9]{40}$/.test(incumbentSourceCommit??'')||!/^[a-f0-9]{40}$/.test(candidateSourceCommit??''))throw Error('EXACT_SOURCE_COMMIT_REQUIRED');
    const pinnedKey=[...createPublicKey(publicKey).export({type:'spki',format:'der'})];
    const incumbent=verifyPackage(incumbentRoot,publicKey,{origin,channel:'stable',sourceCommit:incumbentSourceCommit});
    const candidate=verifyPackage(candidateRoot,publicKey,{origin,channel:'experimental',sourceCommit:candidateSourceCommit});
    if(!Number.isSafeInteger(incumbent.sequence)||!Number.isSafeInteger(candidate.sequence)||
        incumbent.sequence<1||candidate.sequence<=incumbent.sequence||incumbent.workspaceSchema!==1||
        candidate.workspaceSchema!==1||!candidate.readableWorkspaceSchemas?.includes(incumbent.workspaceSchema))
        throw Error('ROUTER_RELEASE_SEQUENCE_OR_SCHEMA_REFUSED');
    const releases=[incumbentRoot,candidateRoot].map(root=>{
        const envelope=JSON.parse(readFileSync(join(root,'candidate-release.json'),'utf8'));
        return {releaseId:JSON.parse(envelope.payload).releaseId,manifestFingerprint:sha256(JSON.stringify(envelope.payload))};
    });
    if(releases[0].releaseId===releases[1].releaseId)throw Error('ROUTER_RELEASE_ID_CONFLICT');
    const trustId=sha256(JSON.stringify({origin,pinnedKey,releases}));
    const source=documentRouterSource({origin,pinnedKey,releases,trustId});
    return {source,approval:{schema:1,kind:'isolated-router-provision',origin,trustId,
        scriptDigest:sha256(source),scriptPath:'/__rc_route__/worker.js',scope:'/__rc_route__/',publishAllowed:false}};
}
