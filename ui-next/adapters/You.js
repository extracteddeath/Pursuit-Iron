// You and Settings — boards You, Settings (+ tablets).
// You: readStrengthDashboard (achievements level/xp/stats, standards),
// readProfileDashboard (bodyweight), readGymDashboard, readInjuryDashboard.
// Settings: the Theme row is a summary of theme.js (chosen only on Themes);
// device preferences in localStorage.
import {Adapter} from '../board.js';
import {readTheme} from '../theme.js';
import {readProfile,readUnit,savePreferredUnit} from './Onboarding.js';
import {exerciseName} from '../models/today.mjs';
import {readStrengthSelected} from './StrengthStandards.js';
import {setUiNextEnabled} from '../../rewrite-engine/ui-choice.mjs';

const num=n=>Number(n).toLocaleString('en-US');
const MILESTONES=[1,10,25,50,100,150,200,300,500,750,1000];
// Consecutive civil weeks (Monday start, device time) with a finished
// workout, ending this week or last week; 0 when the run has lapsed.
export function currentWeekStreak(times,now){
    const monday=t=>{const d=new Date(t);d.setHours(12,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return Math.round(d.getTime()/86400000);};
    const weeks=new Set(times.map(monday)),wk=7;let k=monday(now);
    if(!weeks.has(k))k-=wk;
    let n=0;while(weeks.has(k)){n++;k-=wk;}
    return n;
}
const EXP={beginner:'Beginner',novice:'Novice',intermediate:'Intermediate',advanced:'Advanced',elite:'Elite'};
const wave=(p,W=358)=>{const x1=Math.max(0,Math.min(1,p))*W,y=6;let d='M0,'+y;for(let x=2;x<=x1;x+=2)d+=' L'+x+','+(y+3*Math.sin(x/22*2*Math.PI)).toFixed(2);return {on:d,off:'M'+(x1+8)+','+y+' L'+W+','+y};};

export class YouAdapter extends Adapter{
    constructor(ctx){super(ctx);this.d={};}
    mount(){void this.load();}
    async load(){
        const [str,prof,gyms,inj,hist]=await Promise.all([
            readStrengthSelected(this),
            this.fetch(rev=>this.session.readProfileDashboard({workspaceRevision:rev})),
            this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev})),
            this.fetch(rev=>this.session.readInjuryDashboard({workspaceRevision:rev})),
            this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:50}))]);
        this.d={str,prof,gyms,inj,hist:hist?.status==='training_history_ready'?hist:null};this.forceUpdate();
    }
    renderVals(){
        const {str,prof,gyms,inj}=this.d,s=this.screen,prefs=s.view?.plan?.preferences??{};
        const ach=str?.achievements,lvl=ach?.level,stats=ach?.stats;
        const unit=prof?.displayUnit??str?.displayUnit??'lb',P=prof?.profile;
        // Latest weigh-in in the display unit (weights carry their own mass unit).
        const conv=m=>m.unit===unit?m.value:unit==='kg'?m.value*0.45359237:m.value/0.45359237;
        const bw=(P?.weights??[]).slice().sort((x,y)=>y.observedAt-x.observedAt)[0];
        const reg=gyms?.registry,gym=reg?.gyms?.find(g=>g.id===reg.defaultGymId)??reg?.gyms?.[0];
        const activeInj=inj?.active??[];
        const done=(ach?.milestones??[]).filter(m=>m.done);
        const nextM=(ach?.milestones??[]).filter(m=>!m.done).sort((x,y)=>y.progress-x.progress)[0];
        // Standards card: one headline and one next step (the detail lives on StrengthStandards).
        const st=str?.standards,ready=st?.status==='strength_standards_ready'&&Number.isFinite(st.overall);
        const missing=!P?.bodyWeight||!P?.settings?.reference;
        const weak=ready&&st.patterns?.length?st.patterns.reduce((x,y)=>y.score<x.score?y:x):null;
        const wr=weak&&st.selected?.find(x=>x.scope===weak.scope);
        const R=n=>Math.round(n);
        const stats3=[[stats?num(stats.n):'—','workouts'],[stats?num(stats.prs):'—',stats?.prs===1?'all-time PR':'all-time PRs'],[stats?String(stats.best)+(stats.best===1?' wk':' wks'):'—','best streak']];
        const person=readProfile(),displayName=typeof person?.name==='string'&&person.name.trim()?person.name.trim().slice(0,60):'You';
        const rows=[
            {t:'Personal details',v:'Edit',href:'Onboarding.dc.html?profile=1'},
            {t:'Bodyweight',v:bw?R(conv(bw.mass)*10)/10+' '+unit+' · '+new Date(bw.observedAt).toLocaleDateString('en-US',{weekday:'short'}):'Log',href:'Body.dc.html'},
            {t:'Gyms and equipment',v:gym?gym.label:'Set up',href:'Gyms.dc.html'},
            {t:'Injury journal',v:activeInj.length?activeInj.length+' active':'Nothing active',href:'Injuries.dc.html',fg:activeInj.length?'var(--err)':'var(--osv)'},
            {t:'Tools',v:'Plates, 1RM, RIR',href:'Tools.dc.html'}
        ].map((r,i)=>({fg:'var(--osv)',...r,line:i?'1px solid var(--schh)':'0'}));
        // Android layout (layouts/You.js).
        const go=(n,p)=>()=>this.ctx.go(n,p);
        const finished=(this.d.hist?.workouts??[]).map(w=>w.finishedAt).filter(Number.isFinite);
        const streak=currentWeekStreak(finished,Date.now());
        const n=stats?.n??0,target=MILESTONES.find(m=>m>n)??(Math.floor(n/250)+1)*250;
        const bestE=(str?.estimated?.rows??[]).filter(r=>r.has&&Number.isFinite(r.val)).sort((a,b)=>b.val-a.val)[0];
        const bwDisplay=bw?conv(bw.mass):null;
        const wk=w=>w===1?'1 wk':w+' wks';
        const last=finished.length?new Date(Math.max(...finished)).toLocaleDateString('en-US',{month:'short',day:'numeric'}):null;
        const layout={
            settings:go('Settings'),editProfile:go('Onboarding',{profile:'1'}),standards:go('StrengthStandards'),
            tiles:[{v:stats?num(stats.n):'—',l:'workouts logged'},{v:stats?num(stats.totalSets??0):'—',l:'working sets'},
                {v:this.d.hist?wk(streak):'—',l:'current streak'},{v:stats?num(stats.prs):'—',l:'all-time PRs'}],
            std:{score:ready?st.overall:null,ratios:ready&&bwDisplay?(st.selected??[]).slice(0,3).map(x=>({lift:exerciseName(s,x.identity.exerciseId).replace(/^(Barbell|Back) /,''),
                ratio:(x.sourceLoad/bwDisplay).toFixed(2)+'×',tier:x.level??''})):[]},
            mile:{count:num(n)+' / '+num(target)+' workouts',progress:n/target,
                tiles:[{v:num(target),l:'workouts milestone'},{v:stats?wk(stats.best??0):'—',l:'longest streak'},
                    {v:bestE?num(Math.round(bestE.val)):'—',l:bestE?'best e1RM · '+bestE.label:'best e1RM'}]},
            rows:[
                {badge:'WH',t:'Workout history',s:n?num(n)+' workouts'+(last?' · last '+last:''):'No workouts yet',trail:'Open',go:go('HistoryList')},
                {badge:'GY',t:'Gyms and equipment',s:gym?gym.label+' active':'Set up your gym',trail:'Configure',go:go('Gyms')},
                {badge:'BW',t:'Bodyweight',s:bw?R(bwDisplay*10)/10+' '+unit+' · '+new Date(bw.observedAt).toLocaleDateString('en-US',{month:'short',day:'numeric'}):'No weigh-ins yet',trail:'Log',go:go('Body')},
                {badge:'IJ',t:'Injury journal',s:activeInj.length?activeInj.length+' active':'No active injuries',trail:'Open',go:go('Injuries'),danger:activeInj.length>0},
                {badge:'TL',t:'Tools',s:'Plates, 1RM and RIR load calculators',trail:'Open',go:go('Tools')},
                {badge:'ST',t:'All settings',s:'Theme ('+readTheme().name+'), units, timer, coach',trail:'Open',go:go('Settings')}]};
        return {
            layout,
            initial:Array.from(displayName)[0].toUpperCase(),name:displayName,youSub:[EXP[prefs.experience]??'',prefs.days?prefs.days+' days a week':'',unit].filter(Boolean).join(' · '),
            stats:stats3.map(([v,l],i)=>({v,l,line:i?'1px solid var(--schh)':'0'})),
            scoreV:ready?String(R(st.overall)):'—',scoreDash:ready?(st.overall/100*182.2).toFixed(1)+' 182.2':'0 182.2',
            ringOp:ready?1:0,scoreAria:ready?'Strength Score '+R(st.overall)+' of 100':'Strength Score unavailable',
            stdLvl:ready?(st.overallLevel??'—'):missing?'Add your details':'Not enough lifts yet',
            stdNext:ready?(wr?.nextMilestone?exerciseName(s,wr.identity.exerciseId)+' +'+R(wr.nextMilestone.load-wr.sourceLoad)+' '+unit+' to '+wr.nextMilestone.level:'Top of the table')
                :missing?'Bodyweight and sex unlock your standards':'Log squat, bench, deadlift or overhead press',
            lvlT:lvl?'Level '+lvl.level+' · '+lvl.title:'Level',lvlXp:lvl?lvl.xpIntoLevel+' / '+lvl.xpForLevel+' XP to '+(lvl.level+1):'',xp:wave(lvl?.progress??0),
            achOn:!!(nextM||done.length),achLine:nextM?'Next · '+nextM.label+', '+nextM.description.charAt(0).toLowerCase()+nextM.description.slice(1)+' · '+R(nextM.progress*100)+'%':done.length+' milestones earned',
            rows,deadOn:!!this.state.deadMsg,deadMsg:this.state.deadMsg??'',deadHide:()=>this.setState({deadMsg:''}),
            dead0:()=>this.setState({deadMsg:'Sharing a profile card isn’t available yet.'}),dead1:()=>this.ctx.go('StrengthStandards')
        };
    }
}

const PREF='pi:ui-next:prefs';
const readPrefs=()=>{try{return JSON.parse(localStorage.getItem(PREF)??'{}');}catch{return {};}};
export class SettingsAdapter extends Adapter{
    mount(){this.f=()=>this.forceUpdate();addEventListener('pi:theme',this.f);}
    unmount(){removeEventListener('pi:theme',this.f);}
    renderVals(){
        const p=readPrefs(),save=o=>{try{localStorage.setItem(PREF,JSON.stringify({...readPrefs(),...o}));}catch{}this.forceUpdate();};
        const tg=(on,t,d,flip)=>({t,d,on:on?'true':'false',line:'0',track:on?'var(--p)':'var(--schh)',bord:on?'none':'inset 0 0 0 2px var(--ol)',
            thumb:on?'var(--op)':'var(--ol)',size:on?'24px':'16px',x:on?'24px':'8px',flip});
        // Theme is a read-only summary; palette and mode are chosen on Themes.
        const th=readTheme();
        return {
            engineUpdate:false,
            themeName:th.name,themeMode:th.prefLabel,themeSwatch:th.swatch,
            look:[tg(!!p.comfort,'Comfort motion','Replaces springs and morphs with instant changes',()=>save({comfort:!p.comfort})),
                // B1114: device-only display choice; the app reloads into the classic screens.
                tg(false,'Classic screens','Older screens, some features missing · Use the new design is on every screen',()=>setUiNextEnabled(false))],
            work:[tg(p.wake!==false,'Keep screen on','While a workout is open',()=>save({wake:p.wake===false})),
                tg(!!p.adapt,'Adaptive rest','Suggest rest from your actual sets',()=>save({adapt:!p.adapt})),
                tg(!!p.pm,'+/− weight entry','Steppers instead of the keyboard',()=>save({pm:!p.pm})),
                // Engine preferred unit (reviewed profile event); gym stock and logged sets keep their own units.
                tg(readUnit(this.screen)==='kg','Use kilograms','New manual weights and displays · gyms keep their own units',
                    ()=>void savePreferredUnit(this,readUnit(this.screen)==='kg'?'lb':'kg').then(()=>this.forceUpdate()))],
            dirs:[['All settings','Search every setting by name','SettingsDirectory'],
                ['Units and rounding','Bar, plates and steps per gym','Gyms'],['Gyms and equipment','Plates, bars, machines','Gyms'],
                ['Schedule','Training days and order','Schedule'],['Reminders','Training days and backups','Reminders'],
                ['Health data','Health Connect · sleep, heart rate, weight','HealthData'],['Rest timer and alerts','Sound and vibration','Reminders'],
                ['Coaching','Auto Coach permissions and preferences','CoachModes'],['Data, backup and engine','Encrypted backup · CSV · self-check','Data'],
                ['Injury journal','Pain reports and restrictions','Injuries'],['Run setup again','Restore, upgrade or start fresh','Onboarding'],['Help and about',(globalThis.__pursuitRelease?.build?'Build '+globalThis.__pursuitRelease.build+' · ':'')+'Changelog · offline help','Search']]
                .map(([t,d,b])=>({t,d,href:b+'.dc.html',line:'0'}))
        };
    }
}
