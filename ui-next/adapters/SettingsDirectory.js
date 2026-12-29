// All settings — board SettingsDirectory. A searchable index of every place a
// setting lives in this app (names, descriptions and search words), each
// opening its board. Phone-only settings are listed and marked, not faked.
import {Adapter} from '../board.js';

const G=[['Training',[['Schedule','Fixed days or in order · move or skip','calendar days week rest','Schedule'],
        ['Auto Coach','What proposals may change · decision history','coach permissions undo','CoachManage'],
        ['Coaching mode','Fixed program or continuous Auto Coach','auto coach mode pause','CoachModes'],
        ['Training maxes','Percentage lifts like 5/3/1, Rippler, GZCLP','tm 531 percent max','TrainingMaxes']]],
    ['Equipment',[['Gyms and equipment','Units, plates, increments, machines','gym plates kg lb units unit','Gyms'],
        ['Custom exercises','Create, rename or archive','exercise custom','Exercises']]],
    ['You',[['Bodyweight and measurements','Weigh-ins and body sites','weight body measure','Body'],
        ['Strength standards','Sex, age and bodyweight for scores','standards score sex age','StrengthStandards'],
        ['Injury journal','Report, protect, resolve','pain injury hurt','Injuries']]],
    ['App',[['Theme','Colour and dark mode','dark colour color theme','Themes'],
        ['Data and backup','Backup, restore, CSV export and import, program check','export import csv backup restore','Data'],
        ['Help and about','Report a problem, privacy policy, health note','help about contact support bug feedback email privacy policy medical build version','About'],
        ['Reminders','On the phone app','notify notification reminder',null],
        ['Health data','On the phone app','sleep heart health connect',null]]]];

export class SettingsDirectoryAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={q:'',toast:''};}
    renderVals(){
        const S=this.state,set=o=>this.setState(o),q=S.q.trim().toLowerCase();
        const groups=G.map(([t,rows])=>({t,rows:rows.filter(r=>!q||(r[0]+' '+r[1]+' '+r[2]).toLowerCase().includes(q)).map((r,i)=>({t:r[0],d:r[1],tag:r[3]?'':'phone',
            line:i?'1px solid var(--schh)':'0',go:()=>r[3]?this.ctx.go(r[3]):set({toast:r[0]+' is set in the Pursuit Iron phone app.'})}))})).filter(g=>g.rows.length);
        return {toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''}),q:S.q,setQ:e=>set({q:e.target.value}),groups,none:!groups.length,noneT:'Nothing matches “'+S.q+'”.'};
    }
}
