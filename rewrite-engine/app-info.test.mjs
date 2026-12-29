import test from 'node:test';
import assert from 'node:assert/strict';
import {APP_INFO,problemReport,reportHref} from './app-info.mjs';

test('a problem report names the build and carries no line it was not given',()=>{
    const r=problemReport({app:'Pursuit Iron web, build 1187',details:['Browser: Test\r\nBcc: someone@example.com','',null]});
    assert.equal(r.to,APP_INFO.support);
    assert.equal(r.subject,'Pursuit Iron web, build 1187 problem');
    assert.deepEqual(r.body.split('\n').slice(-3),['About the app and device:','Pursuit Iron web, build 1187','Browser: Test Bcc: someone@example.com']);
});
test('the mail link keeps the address and escapes the rest',()=>{
    const u=new URL(reportHref(problemReport({app:'A & B?',details:['x=1&y=2']})));
    assert.equal(u.protocol,'mailto:');assert.equal(u.pathname,APP_INFO.support);
    assert.deepEqual([...u.searchParams.keys()],['subject','body']);
    assert.equal(u.searchParams.get('subject'),'A & B? problem');
    assert.match(u.searchParams.get('body'),/\r\nx=1&y=2$/);
});
test('the policy address is an https page and the health note says what the app is not',()=>{
    assert.equal(new URL(APP_INFO.policyUrl).protocol,'https:');
    assert.match(APP_INFO.health,/not a medical device/);
    assert.match(APP_INFO.health,/does not diagnose, treat, cure or prevent any medical condition/);
});
