// Prelude for the shared engine bundle (scripts/build-shared-engine.mjs).
// A bare JavaScript engine, like the Android app's, has the language but none
// of the browser's extras. This fills only what the engine uses, and only when
// it is missing: structuredClone, TextEncoder, performance.now, timers,
// crypto.subtle.digest('SHA-256'), crypto.getRandomValues and
// crypto.randomUUID. Randomness comes from entropy the host passes in with
// each call (its secure random source), stretched with SHA-256.
// findLast and findLastIndex (ES2023): missing from older on-device engines.
for(const [name,pick] of [['findLastIndex',(a,i)=>i],['findLast',(a,i)=>i<0?undefined:a[i]]])
    if(!Array.prototype[name])Object.defineProperty(Array.prototype,name,{writable:true,configurable:true,value:function(test,self){
        let i=this.length-1;while(i>=0&&!test.call(self,this[i],i,this))i--;return pick(this,i);}});
(function(g){
    'use strict';
    if(typeof g.structuredClone!=='function'){
        const clone=(v,seen)=>{
            if(v===null||typeof v!=='object')return v;
            if(seen.has(v))return seen.get(v);
            let out;
            if(Array.isArray(v)){out=[];seen.set(v,out);for(let i=0;i<v.length;i++)out[i]=clone(v[i],seen);return out;}
            if(v instanceof Date)return new Date(v.getTime());
            if(v instanceof Map){out=new Map();seen.set(v,out);for(const [k,x] of v)out.set(clone(k,seen),clone(x,seen));return out;}
            if(v instanceof Set){out=new Set();seen.set(v,out);for(const x of v)out.add(clone(x,seen));return out;}
            if(ArrayBuffer.isView(v))return v.slice();
            if(v instanceof ArrayBuffer)return v.slice(0);
            if(typeof v==='function')throw new Error('DataCloneError');
            out={};seen.set(v,out);for(const k of Object.keys(v))out[k]=clone(v[k],seen);return out;
        };
        g.structuredClone=v=>clone(v,new Map());
    }
    if(typeof g.TextEncoder!=='function'){
        g.TextEncoder=class TextEncoder{
            get encoding(){return 'utf-8';}
            encode(s=''){
                s=String(s);const out=[];
                for(let i=0;i<s.length;i++){
                    let c=s.charCodeAt(i);
                    if(c>=0xd800&&c<0xdc00&&i+1<s.length){const d=s.charCodeAt(i+1);if(d>=0xdc00&&d<0xe000){c=0x10000+((c-0xd800)<<10)+(d-0xdc00);i++;}else c=0xfffd;}
                    else if(c>=0xd800&&c<0xe000)c=0xfffd;
                    if(c<0x80)out.push(c);
                    else if(c<0x800)out.push(0xc0|c>>6,0x80|c&63);
                    else if(c<0x10000)out.push(0xe0|c>>12,0x80|c>>6&63,0x80|c&63);
                    else out.push(0xf0|c>>18,0x80|c>>12&63,0x80|c>>6&63,0x80|c&63);
                }
                return new Uint8Array(out);
            }
        };
    }
    if(typeof g.TextDecoder!=='function'){
        g.TextDecoder=class TextDecoder{
            constructor(label='utf-8',options={}){if(!/^utf-?8$/i.test(String(label)))throw new RangeError('UNSUPPORTED_ENCODING');this.fatal=!!options.fatal;}
            get encoding(){return 'utf-8';}
            decode(input){
                const b=input===undefined?new Uint8Array(0):input instanceof ArrayBuffer?new Uint8Array(input):new Uint8Array(input.buffer,input.byteOffset,input.byteLength);
                let s='';const bad=()=>{if(this.fatal)throw new TypeError('The encoded data was not valid utf-8');return 0xfffd;};
                for(let i=0;i<b.length;){
                    const c=b[i];let cp,n;
                    if(c<0x80){cp=c;n=1;}else if(c>=0xc2&&c<0xe0){cp=c&31;n=2;}else if(c>=0xe0&&c<0xf0){cp=c&15;n=3;}else if(c>=0xf0&&c<0xf5){cp=c&7;n=4;}else{s+=String.fromCodePoint(bad());i++;continue;}
                    if(i+n>b.length){s+=String.fromCodePoint(bad());break;}
                    let ok=true;for(let k=1;k<n;k++){const x=b[i+k];if((x&0xc0)!==0x80){ok=false;break;}cp=cp<<6|x&63;}
                    if(!ok||(n===3&&cp<0x800)||(n===4&&(cp<0x10000||cp>0x10ffff))||(cp>=0xd800&&cp<0xe000)){s+=String.fromCodePoint(bad());i++;continue;}
                    s+=String.fromCodePoint(cp);i+=n;
                }
                return s;
            }
        };
    }
    const B64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    if(typeof g.btoa!=='function')g.btoa=str=>{
        str=String(str);let out='';
        for(let i=0;i<str.length;i+=3){
            const a=str.charCodeAt(i),b=str.charCodeAt(i+1),c=str.charCodeAt(i+2);
            if(a>255||b>255||c>255)throw new Error('InvalidCharacterError');
            const n=a<<16|(b||0)<<8|(c||0);
            out+=B64[n>>18&63]+B64[n>>12&63]+(i+1<str.length?B64[n>>6&63]:'=')+(i+2<str.length?B64[n&63]:'=');
        }
        return out;
    };
    if(typeof g.atob!=='function')g.atob=b64=>{
        const s=String(b64).replace(/[\t\n\f\r ]/g,'');
        if(s.length%4===1||/[^A-Za-z0-9+/=]/.test(s)||/=[^=]/.test(s))throw new Error('InvalidCharacterError');
        let out='',buf=0,bits=0;
        for(const ch of s.replace(/=+$/,'')){buf=buf<<6|B64.indexOf(ch);bits+=6;if(bits>=8){bits-=8;out+=String.fromCharCode(buf>>bits&255);}}
        return out;
    };
    if(typeof g.performance?.now!=='function')g.performance={...(g.performance??{}),now:()=>Date.now()};
    // Timers: the engine's own waits are retries for a busy store, which a
    // single-threaded host never has; run them on the microtask queue.
    if(typeof g.setTimeout!=='function'){
        let next=1;const live=new Set();
        g.setTimeout=(fn,ms,...args)=>{const id=next++;live.add(id);Promise.resolve().then(()=>{if(live.delete(id))fn(...args);});return id;};
        g.clearTimeout=id=>{live.delete(id);};
    }
    if(typeof g.queueMicrotask!=='function')g.queueMicrotask=fn=>{Promise.resolve().then(fn);};
    // SHA-256 (FIPS 180-4).
    const K=new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
        0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
        0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
        0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
    function sha256(bytes){
        const l=bytes.length,n=((l+9+63)>>6)<<6,m=new Uint8Array(n);m.set(bytes);m[l]=0x80;
        const bits=l*8;const dv=new DataView(m.buffer);dv.setUint32(n-4,bits>>>0);dv.setUint32(n-8,Math.floor(bits/0x100000000));
        const H=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]),W=new Uint32Array(64);
        const r=(x,k)=>x>>>k|x<<(32-k);
        for(let o=0;o<n;o+=64){
            for(let i=0;i<16;i++)W[i]=dv.getUint32(o+i*4);
            for(let i=16;i<64;i++){const s0=r(W[i-15],7)^r(W[i-15],18)^W[i-15]>>>3,s1=r(W[i-2],17)^r(W[i-2],19)^W[i-2]>>>10;W[i]=W[i-16]+s0+W[i-7]+s1;}
            let [a,b,c,d,e,f,gg,h]=H;
            for(let i=0;i<64;i++){
                const t1=h+(r(e,6)^r(e,11)^r(e,25))+(e&f^~e&gg)+K[i]+W[i]>>>0,t2=(r(a,2)^r(a,13)^r(a,22))+(a&b^a&c^b&c)>>>0;
                h=gg;gg=f;f=e;e=d+t1>>>0;d=c;c=b;b=a;a=t1+t2>>>0;
            }
            H[0]+=a;H[1]+=b;H[2]+=c;H[3]+=d;H[4]+=e;H[5]+=f;H[6]+=gg;H[7]+=h;
        }
        const out=new Uint8Array(32),ov=new DataView(out.buffer);for(let i=0;i<8;i++)ov.setUint32(i*4,H[i]);return out;
    }
    const bytesOf=d=>d instanceof ArrayBuffer?new Uint8Array(d):ArrayBuffer.isView(d)?new Uint8Array(d.buffer,d.byteOffset,d.byteLength):null;
    // Entropy pool: the host adds fresh secure random bytes with every call.
    let pool=new Uint8Array(0),counter=0,added=false;
    g.__pursuitAddEntropy=hex=>{
        if(typeof hex!=='string'||!/^(?:[0-9a-f]{2}){32,}$/.test(hex))throw new Error('HOST_ENTROPY_REQUIRED');
        const fresh=new Uint8Array(hex.length/2);for(let i=0;i<fresh.length;i++)fresh[i]=parseInt(hex.slice(i*2,i*2+2),16);
        const m=new Uint8Array(pool.length+fresh.length);m.set(pool);m.set(fresh,pool.length);pool=sha256(m);added=true;
    };
    const random=n=>{
        if(!added)throw new Error('HOST_ENTROPY_REQUIRED');
        const out=new Uint8Array(n);let o=0;
        while(o<n){const c=new Uint8Array(pool.length+4);c.set(pool);new DataView(c.buffer).setUint32(pool.length,counter++);const block=sha256(c);out.set(block.subarray(0,Math.min(32,n-o)),o);o+=32;}
        return out;
    };
    const crypto=g.crypto??{};
    const nativeRandom=typeof crypto.getRandomValues==='function';
    if(!nativeRandom)crypto.getRandomValues=a=>{const v=bytesOf(a);if(!v)throw new TypeError('TypeMismatchError');v.set(random(v.length));return a;};
    if(typeof crypto.randomUUID!=='function')crypto.randomUUID=()=>{const b=new Uint8Array(16);crypto.getRandomValues(b);b[6]=b[6]&15|64;b[8]=b[8]&63|128;
        const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);};
    if(!crypto.subtle){
        const unsupported=()=>Promise.reject(Object.assign(new Error('NOT_SUPPORTED_IN_SHARED_HOST'),{name:'NotSupportedError'}));
        crypto.subtle={
            digest(alg,data){
                const name=typeof alg==='string'?alg:alg?.name;const v=bytesOf(data);
                if(String(name).toUpperCase()!=='SHA-256'||!v)return unsupported();
                return Promise.resolve(sha256(v).buffer);
            },
            importKey:unsupported,deriveKey:unsupported,encrypt:unsupported,decrypt:unsupported
        };
    }
    g.crypto=crypto;
    g.__pursuitSha256=sha256;
})(globalThis);
