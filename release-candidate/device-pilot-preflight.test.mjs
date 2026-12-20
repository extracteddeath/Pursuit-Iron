import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectPilotTransport} from './device-pilot-preflight.mjs';
test('physical pilot requires explicitly selected authorized device and unused local and remote ports',()=>{
    const args={origin:'http://127.0.0.1:4173',serial:'synthetic-device',
        devices:'List of devices attached\nsynthetic-device\tdevice\nother\tunauthorized\n',
        mappings:'usb tcp:4174 tcp:4174\n',androidRelease:'17\n',sdk:'37\n',occupied:false};
    const proof=inspectPilotTransport(args);
    assert.equal(proof.authorizedDeviceObserved,true);
    assert.equal(proof.remotePortUnused,true);
    assert.equal(proof.localPortUnused,true);
    assert.equal(proof.profileIsolationConfirmed,false);
    assert.equal(proof.physicalAcceptance,false);
    assert.equal(proof.mayInstall,false);
    assert.equal(proof.publishAllowed,false);
    for(const patch of [{serial:'other'},{serial:'absent'},
        {devices:'List of devices attached\nsynthetic-device offline\n'},
        {devices:args.devices+'synthetic-device device\n'}])
        assert.throws(()=>inspectPilotTransport({...args,...patch}),/PILOT_AUTHORIZED_DEVICE_REQUIRED/);
    for(const patch of [{origin:'https://example.com'},{origin:'http://127.0.0.1:81'},{serial:'-d'}])
        assert.throws(()=>inspectPilotTransport({...args,...patch}),/PILOT_EXACT_LOCAL_SCOPE_REQUIRED/);
    assert.throws(()=>inspectPilotTransport({...args,mappings:'usb tcp:4173 tcp:9999\n'}),/PILOT_REMOTE_PORT_IN_USE/);
    assert.throws(()=>inspectPilotTransport({...args,mappings:'unknown format'}),/PILOT_MAPPING_FORMAT_UNKNOWN/);
    for(const occupied of [true,null,undefined])assert.throws(()=>inspectPilotTransport({...args,occupied}),/PILOT_LOCAL_PORT_IN_USE_OR_UNKNOWN/);
    assert.throws(()=>inspectPilotTransport({...args,androidRelease:'unknown'}),/PILOT_ANDROID_IDENTITY_REQUIRED/);
    console.log('IRON_ANDROID_PILOT_PREFLIGHT_SCOPE',JSON.stringify({authorized:true,wrongDeviceRefused:true,
        occupiedRemoteRefused:true,occupiedOrUnknownLocalRefused:true,unknownMappingRefused:true,localOnly:true,
        profileIsolationConfirmed:false,physicalAcceptance:false,mayInstall:false,published:false}));
});
