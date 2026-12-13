// You and Settings — boards You, Settings (+ tablets).
// You: readStrengthDashboard (achievements level/xp/stats, standards),
// readProfileDashboard (bodyweight), readGymDashboard, readInjuryDashboard.
// Settings: palette via applyPresentationTheme (the app's own theme store),
// light/dark via pi:ui-next-mode, device preferences in localStorage.
import {Adapter} from '../board.js';
import {applyPresentationTheme,readPresentationTheme} from '../../modules/presentation-theme.js';
import tokens from '../tokens.json' with {type:'json'};

const num=n=>Number(n).toLocaleString('en-US');
const EXP={beginner:'Beginner',novice:'Novice',intermediate:'Intermediate',advanced:'Advanced',elite:'Elite'};
const rad=(i,n)=>i===0?'24px 24px 8px 8px':(i===n-1?'8px 8px 24px 24px':'8px');
const wave=(p,W=358)=>{const x1=Math.max(0,Math.min(1,p))*W,y=6;let d='M0,'+y;for(let x=2;x<=x1;x+=2)d+=' L'+x+','+(y+3*Math.sin(x/22*2*Math.PI)).toFixed(2);return {on:d,off:'M'+(x1+8)+','+y+' L'+W+','+y};};

export class YouAdapter extends Adapter{
    constructor(ctx){super(ctx);this.d={};}
    mount(){void this.load();}
    async load(){
        const [str,prof,gyms,inj]=await Promise.all([
            this.fetch(rev=>this.session.readStrengthDashboard({workspaceRevision:rev})),
            this.fetch(rev=>this.session.readProfileDashboard({workspaceRevision:rev})),
            this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev})),
            this.fetch(rev=>this.session.readInjuryDashboard({workspaceRevision:rev}))]);
        this.d={str,prof,gyms,inj};this.forceUpdate();
    }
    renderVals(){
        const {str,prof,gyms,inj}=this.d,s=this.screen,prefs=s.view?.plan?.preferences??{};
        const ach=str?.achievements,lvl=ach?.level,stats=ach?.stats;
        const unit=prof?.displayUnit??'lb';
        const weights=(prof?.profile?.weights??[]).slice().sort((a,b)=>b.at-a.at),bw=weights[0];
        const reg=gyms?.registry,gym=reg?.gyms?.find(g=>g.id===reg.defaultGymId)??reg?.gyms?.[0];
        const bar=gym?.stocks?.find(x=>x.inventory?.kind==='barbell')?.inventory;
        const maxBar=bar?bar.barWeight+2*bar.platePairs.reduce((t,p)=>t+p.weight*p.pairs,0):null;
        const activeInj=inj?.active??[];
        const done=(ach?.milestones??[]).filter(m=>m.done).slice(-3).reverse();
        const nextM=(ach?.milestones??[]).filter(m=>!m.done).sort((a,b)=>b.progress-a.progress)[0];
        const std=str?.standards,stdOk=std&&!/unresolved/.test(std.status??'');
        const lifted=str?.lifted?.rows??[];
        const rows=[
            {t:'Gyms and equipment',d:gym?gym.label+' active'+(maxBar?' · plates to '+num(maxBar)+' '+unit:''):'No gym set up',a:'Switch',ic:'GY',tint:'var(--tc)',href:'Gyms.dc.html'},
            {t:'Bodyweight',d:bw?bw.value+' '+unit+' · '+new Date(bw.at).toLocaleDateString('en-US',{weekday:'long'}):'Not logged',a:'Log',ic:'BW',tint:'var(--pc)',href:'Body.dc.html'},
            {t:'Injury journal',d:activeInj.length?activeInj.length+' active':'Nothing active',a:'Open',ic:'IJ',tint:'var(--ec)',href:'Injuries.dc.html'},
            {t:'Tools',d:'Plates, 1RM and RIR load calculators',a:'Open',ic:'TL',tint:'var(--sch)',href:'Tools.dc.html'},
            {t:'All settings',d:'Units, timer, coach, backup',a:'Open',ic:'ST',tint:'var(--sch)',href:'Settings.dc.html'}
        ].map((r,i,a)=>({...r,line:i?'1px solid var(--schh)':'0',rad:rad(i,a.length)}));
        return {
            initial:'Y',name:'You',youSub:[EXP[prefs.experience]??'',prefs.days?prefs.days+' days a week':'',unit].filter(Boolean).join(' · '),
            stats:[{v:stats?num(stats.n):'—',l:'workouts logged'},{v:stats?num(stats.totalSets):'—',l:'working sets'},{v:stats?(stats.best+(stats.best===1?' wk':' wks')):'—',l:'best streak'},{v:stats?num(stats.prs):'—',l:'all-time PRs'}],
            scoreV:stdOk&&Number.isFinite(std.score)?String(std.score):'—',scoreDash:stdOk&&Number.isFinite(std.score)?(std.score/100*182.2).toFixed(1)+' 182.2':'0 182.2',
            scoreAria:stdOk?'Strength Score '+std.score+' of 100':'Strength Score unavailable',
            stdLvl:stdOk?(std.level??'Standards'):'Standards need your details',stdNext:stdOk?(std.summary??''):'Add bodyweight, sex and age to compare lifts',
            std:lifted.map(r=>({n:r.label,x:bw&&r.has?(r.val/bw.value).toFixed(2)+'×':(r.has?num(r.val)+' '+unit:'—'),lvl:r.has?(r.estimated?'estimated':'logged'):'not logged'})),
            lvlT:lvl?'Level '+lvl.level+' · '+lvl.title:'Level',lvlXp:lvl?lvl.xpIntoLevel+' / '+lvl.xpForLevel+' XP to '+(lvl.level+1):'',xp:wave(lvl?.progress??0),
            ach:[...done.map(m=>({v:m.icon??'✓',t:m.label+' · '+m.description,bg:'var(--pc)',fg:'var(--opc)'})),...(nextM?[{v:Math.round(nextM.progress*100)+'%',t:nextM.label+' · '+nextM.description,bg:'var(--sch)',fg:'var(--os)'}]:[])],
            rows,deadOn:!!this.state.deadMsg,deadMsg:this.state.deadMsg??'',deadHide:()=>this.setState({deadMsg:''}),
            dead0:()=>this.setState({deadMsg:'Sharing a profile card isn’t available yet.'}),dead1:()=>this.ctx.go('Body')
        };
    }
}

const PREF='pi:ui-next:prefs';
const readPrefs=()=>{try{return JSON.parse(localStorage.getItem(PREF)??'{}');}catch{return {};}};
export class SettingsAdapter extends Adapter{
    renderVals(){
        const p=readPrefs(),save=o=>{try{localStorage.setItem(PREF,JSON.stringify({...readPrefs(),...o}));}catch{}this.forceUpdate();};
        const mode=(()=>{try{return localStorage.getItem('pi:ui-next-mode')||'system';}catch{return 'system';}})();
        const dark=mode==='dark';
        const pal=readPresentationTheme(globalThis.localStorage);
        const P=tokens.color.palettes;
        const swatch=id=>P[id]?.[dark?'dark':'light']?.p??'#888';
        const tg=(on,t,d,flip)=>({t,d,on:on?'true':'false',line:'0',track:on?'var(--p)':'var(--schh)',bord:on?'none':'inset 0 0 0 2px var(--ol)',
            thumb:on?'var(--op)':'var(--ol)',size:on?'24px':'16px',x:on?'24px':'8px',flip});
        const pick=[...new Set([pal,'ember','rose','patrol'])].slice(0,3);
        const setMode=m=>{try{localStorage.setItem('pi:ui-next-mode',m);}catch{}dispatchEvent(new Event('pi:theme'));this.forceUpdate();};
        return {
            engineUpdate:false,
            themes:[...pick.map(id=>({n:P[id]?.name??id,c:swatch(id),on:id===pal?'true':'false',r:id===pal?'16px':'28px',ring:id===pal?'0 0 0 3px var(--scl), 0 0 0 5px var(--os)':'none',
                pick:()=>{applyPresentationTheme(id,{storage:localStorage});dispatchEvent(new Event('pi:theme'));this.forceUpdate();}})),
                {n:'More',c:'conic-gradient(from 200deg,#8F4C38,#7A5A12,#006A6A,#65558F,#8F4C38)',on:'false',r:'28px',ring:'none',pick:()=>this.ctx.go('Themes')}],
            look:[tg(dark,'Dark theme','Follow system when off',()=>setMode(dark?'system':'dark')),tg(!!p.comfort,'Comfort motion','Replaces springs and morphs with instant changes',()=>save({comfort:!p.comfort}))],
            work:[tg(p.wake!==false,'Keep screen on','While a workout is open',()=>save({wake:p.wake===false})),
                tg(!!p.adapt,'Adaptive rest','Suggest rest from your actual sets',()=>save({adapt:!p.adapt})),
                tg(!!p.pm,'+/− weight entry','Steppers instead of the keyboard',()=>save({pm:!p.pm}))],
            dirs:[['Theme','20 palettes · light and dark','Themes'],['All settings','Search every setting by name','SettingsDirectory'],
                ['Units and rounding','Bar, plates and steps per gym','Gyms'],['Gyms and equipment','Plates, bars, machines','Gyms'],
                ['Schedule','Training days and order','Schedule'],['Reminders','Training days and backups','Reminders'],
                ['Health data','Health Connect · sleep, heart rate, weight','HealthData'],['Rest timer and alerts','Sound and vibration','Reminders'],
                ['Coaching','Auto Coach permissions and preferences','CoachModes'],['Data, backup and engine','Encrypted backup · CSV · self-check','Data'],
                ['Injury journal','Pain reports and restrictions','Injuries'],['Run setup again','Restore, upgrade or start fresh','Onboarding'],['Help and about','Changelog · version · offline help','Search']]
                .map(([t,d,b])=>({t,d,href:b+'.dc.html',line:'0'}))
        };
    }
}
