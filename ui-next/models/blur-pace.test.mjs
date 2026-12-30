import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blurPace,followBlurPace,FRAMES} from './blur-pace.mjs';

test('late frames in a quarter of the scrolling turn the blur off, fewer do not',()=>{
    const run=every=>{const slow=blurPace();return Array.from({length:FRAMES},(_,i)=>slow(i%every===0?34:16.7)).some(Boolean);};
    assert.equal(run(10),false);assert.equal(run(3),true);
});
test('only frames during a scroll count, and it is said once on the page',()=>{
    const heard={},frames=[],root={dataset:{}};let clock=0;
    const doc={documentElement:root,addEventListener:(k,f)=>{heard[k]=f;},removeEventListener:k=>{delete heard[k];}};
    followBlurPace({doc,raf:f=>frames.push(f),now:()=>clock});
    const draw=ms=>{clock+=ms;for(const f of frames.splice(0))f(clock);};
    heard.scroll();draw(16);for(let i=0;i<300;i++)draw(40); // the scroll ended after 120 ms
    assert.equal(root.dataset.blur,undefined);
    for(let i=0;i<FRAMES+5&&heard.scroll;i++){heard.scroll();draw(40);}
    assert.equal(root.dataset.blur,'off');assert.equal(heard.scroll,undefined);
});
test('without blur the bar and the sheets are solid',()=>{
    const css=readFileSync(new URL('../kit.css',import.meta.url),'utf8');
    for(const line of css.split('\n').filter(l=>l.includes('backdrop-filter:blur(var')))assert.match(line,/:root:not\(\[data-blur="off"\]\) \.nx/);
});
