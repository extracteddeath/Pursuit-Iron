// Read-only physical pilot preflight. Never change ADB mappings, launch a
// browser, install an app, read a phone profile, or start a listener.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifyDevicePairKit} from './device-pair-kit.mjs';
const serialOk=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(x)&&!x.startsWith('-');
const portOk=x=>Number.isInteger(x)&&x>=1024&&x<=65535;
export function inspectPilotTransport({origin,serial,devices,mappings,androidRelease,sdk,occupied}){
    const u=new URL(origin),port=Number(u.port);
    if(u.origin!==origin||u.protocol!=='http:'||u.hostname!=='127.0.0.1'||!portOk(port)||!serialOk(serial))
        throw Error('PILOT_EXACT_LOCAL_SCOPE_REQUIRED');
    const rows=devices.trim().split(/\r?\n/).slice(1).map(x=>x.trim().split(/\s+/));
    const found=rows.filter(x=>x[0]===serial);
    if(found.length!==1||found[0][1]!=='device')throw Error('PILOT_AUTHORIZED_DEVICE_REQUIRED');
    if(!/^\d+(?:\.\d+){0,2}$/.test(androidRelease.trim())||!/^\d{1,3}$/.test(sdk.trim()))
        throw Error('PILOT_ANDROID_IDENTITY_REQUIRED');
    // adb reverse --list emits transport, remote and local socket specs.
    // Refuse any occupied remote port; never overwrite even a matching map.
    for(const row of mappings.trim().split(/\r?\n/).filter(Boolean)){
        const cols=row.trim().split(/\s+/);
        if(cols.length!==3||!cols[1]||!cols[2])throw Error('PILOT_MAPPING_FORMAT_UNKNOWN');
        if(cols[1]==='tcp:'+port)throw Error('PILOT_REMOTE_PORT_IN_USE');
    }
    if(occupied!==false)throw Error('PILOT_LOCAL_PORT_IN_USE_OR_UNKNOWN');
    return {schema:1,kind:'isolated-android-pilot-preflight',origin,port,
        androidRelease:androidRelease.trim(),androidSdk:Number(sdk.trim()),
        authorizedDeviceObserved:true,remotePortUnused:true,localPortUnused:true,
        profileIsolationConfirmed:false,physicalAcceptance:false,mayInstall:false,publishAllowed:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
    const [root,keyPath,origin,stableCommit,candidateCommit,serial,...extra]=process.argv.slice(2);
    if(!root||!keyPath||!origin||!stableCommit||!candidateCommit||!serialOk(serial)||extra.length)
        throw Error('USAGE: device-pilot-preflight.mjs KIT EXTERNAL_PUBLIC_KEY ORIGIN STABLE_COMMIT CANDIDATE_COMMIT DEVICE_SERIAL');
    const receipt=verifyDevicePairKit({root,publicKey:readFileSync(keyPath),origin,stableCommit,candidateCommit});
    const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',timeout:10000});
    const devices=adb('devices'),mappings=adb('-s',serial,'reverse','--list');
    const androidRelease=adb('-s',serial,'shell','getprop','ro.build.version.release');
    const sdk=adb('-s',serial,'shell','getprop','ro.build.version.sdk');
    // A successful loopback TCP connection establishes occupation. Refusal
    // is only a point-in-time observation, never a port reservation.
    const {createConnection}=await import('node:net');
    const occupied=await new Promise(resolve=>{
        const socket=createConnection({host:'127.0.0.1',port:Number(new URL(origin).port)});
        socket.setTimeout(2000);socket.once('connect',()=>{socket.destroy();resolve(true)});
        socket.once('error',e=>resolve(e.code==='ECONNREFUSED'?false:null));
        socket.once('timeout',()=>{socket.destroy();resolve(null)});
    });
    const proof=inspectPilotTransport({origin,serial,devices,mappings,androidRelease,sdk,occupied});
    console.log('IRON_ANDROID_PILOT_PREFLIGHT',JSON.stringify({...proof,stable:receipt.stable,experimental:receipt.experimental,
        publicKeySha256:receipt.publicKeySha256,distinctSources:receipt.distinctSources}));
}
