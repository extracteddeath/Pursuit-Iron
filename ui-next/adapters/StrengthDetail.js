// Strength share card — board StrengthDetail (spec board, "Share card" state).
// Opened from Strength standards. The image is drawn on the device from the
// same readStrengthDashboard selection the standards page shows (estimated
// maxima, first equipment choice). Only what's switched on is drawn; nothing
// leaves the device unless the athlete shares or saves the image.
import {Adapter} from '../board.js';
import {exerciseName} from '../models/today.mjs';
import {readStrengthSelected} from './StrengthStandards.js';

const R=n=>Math.round(n);
const SW=[['score','Score and level'],['lifts','Lift numbers'],['bw','Bodyweight'],['name','Name']];

export class StrengthDetailAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={on:{score:true,lifts:false,bw:false,name:false},url:'',toast:''};this.d=null;this.p=null;}
    mount(){void this.load();}
    unmount(){if(this.state.url)URL.revokeObjectURL(this.state.url);}
    async load(){
        const p=await this.fetch(rev=>this.session.readProfileDashboard({workspaceRevision:rev}));this.p=p?.profile??null;
        const d=await readStrengthSelected(this);this.d=d?.status==='strength_dashboard_ready'?d:null;
        await this.draw();
    }
    facts(){
        const d=this.d,st=d?.standards,ready=st?.status==='strength_standards_ready'&&st.overall!=null,unit=d?.displayUnit??'lb',p=this.p;
        return {ready,unit,score:ready?st.overall:null,level:ready?st.overallLevel:null,
            lifts:ready?st.selected.filter(r=>r.sourceLoad!=null).map(r=>({n:exerciseName(this.screen,r.identity.exerciseId),v:R(r.sourceLoad)+' '+unit,l:r.level??''})):[],
            bw:p?.bodyWeight?R(p.bodyWeight.value)+' '+(p.bodyWeight.unit??unit):null,
            name:p?.settings?.displayName??p?.displayName??null};
    }
    async draw(){
        const f=this.facts(),on=this.state.on;
        if(typeof document==='undefined'||!f.ready){this.forceUpdate();return;}
        const W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
        g.fillStyle='#8F4C38';g.fillRect(0,0,W,H);
        g.fillStyle='#FFDBD1';g.font='700 40px "Roboto Flex",system-ui,sans-serif';g.fillText('PURSUIT IRON · STRENGTH',80,130);
        let y=260;
        if(on.name&&f.name){g.fillStyle='#FFFFFF';g.font='600 56px "Roboto Flex",system-ui,sans-serif';g.fillText(f.name,80,y);y+=110;}
        if(on.score){g.fillStyle='#FFFFFF';g.font='800 300px "Roboto Flex",system-ui,sans-serif';g.fillText(String(f.score),70,y+250);
            g.font='700 72px "Roboto Flex",system-ui,sans-serif';g.fillStyle='#FFDBD1';g.fillText(f.level??'',80,y+360);y+=460;}
        if(on.lifts){g.font='600 48px "Roboto Flex",system-ui,sans-serif';
            for(const x of f.lifts.slice(0,5)){g.fillStyle='#FFFFFF';g.fillText(x.n,80,y);g.textAlign='right';g.fillText(x.v,W-80,y);g.textAlign='left';y+=78;}
            g.fillStyle='#FFDBD1';g.font='500 32px "Roboto Flex",system-ui,sans-serif';g.fillText('Estimated one-rep maxima',80,y);y+=70;}
        if(on.bw&&f.bw){g.fillStyle='#FFDBD1';g.font='600 44px "Roboto Flex",system-ui,sans-serif';g.fillText('Bodyweight '+f.bw,80,y);}
        g.fillStyle='#FFDBD1';g.font='500 30px "Roboto Flex",system-ui,sans-serif';g.fillText('Levels from a heuristic table, not population percentiles.',80,H-80);
        const blob=await new Promise(r=>c.toBlob(r,'image/png'));
        if(this.state.url)URL.revokeObjectURL(this.state.url);
        this.blob=blob;this.setState({url:blob?URL.createObjectURL(blob):''});
    }
    async share(){
        if(!this.blob){this.setState({toast:'Nothing to share yet'});return;}
        const file=new File([this.blob],'pursuit-strength.png',{type:'image/png'});
        try{
            if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});return;}
        }catch(e){if(e?.name==='AbortError')return;}
        const a=document.createElement('a');a.href=this.state.url;a.download=file.name;a.click();
        this.setState({toast:'Image saved'});
    }
    renderVals(){
        const S=this.state,f=this.facts();
        const sw=on=>({on:on?'true':'false',track:on?'var(--p)':'var(--schh)',bord:on?'none':'inset 0 0 0 2px var(--ol)',thumb:on?'var(--op)':'var(--ol)',size:on?'24px':'16px',x:on?'24px':'8px'});
        const avail={score:true,lifts:f.lifts.length>0,bw:!!f.bw,name:!!f.name};
        return {
            st:{s0:false,s1:false,s2:true},sub:'An image from your strength score, made on this device',stl:[],toastOn:!!S.toast,toast:S.toast,hideToast:()=>this.setState({toast:''}),
            sws:SW.filter(([k])=>avail[k]).map(([k,t])=>({t,sw:sw(S.on[k]),flip:()=>{this.setState({on:{...S.on,[k]:!S.on[k]}});queueMicrotask(()=>void this.draw());}})),
            prevOn:!!S.url,prev:S.url,
            shareNote:f.ready?'Only what’s switched on appears. Drawn on this device; nothing is uploaded.':(this.d?.standards?.status==='strength_standards_ready'?'Log squat, bench, deadlift or overhead press to get a score to share.':'Strength standards need your bodyweight and sex first.'),
            a:{b0:()=>void this.share()}
        };
    }
}
