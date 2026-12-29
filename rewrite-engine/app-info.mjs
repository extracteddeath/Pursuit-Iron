// What Help and about says in both apps: how to report a problem, the privacy
// policy's address and the health note. The web app reads it from here. Android
// keeps a copy of the words (native ui/screens/AboutText.kt), because this
// screen has to open even when the training engine can't start; a test on the
// Android branch compares the two.
export const APP_INFO=Object.freeze({
    title:'Help and about',
    support:'pursuitiron@gmail.com',
    policyUrl:'https://extracteddeath.github.io/Pursuit-Iron/privacy.html',
    helpTitle:'Help questions',helpSub:'How Auto Coach decides, skipped workouts, loads and more',
    reportTitle:'Report a problem',reportSub:'Opens an email to us. Your workouts are not attached.',
    copyTitle:'Copy the email address',copied:'Email address copied.',
    policyTitle:'Privacy policy',policySub:'What the app keeps and where. Opens on the web.',
    healthTitle:'Not medical advice',
    health:'Pursuit Iron is a training app, not a medical device. It does not diagnose, treat, cure or prevent any medical condition. Check with a doctor before you start a new program if you have a health condition or an injury, and stop and get help if you feel chest pain, dizziness or sharp pain.',
});

const clean=(s,max)=>String(s??'').replace(/[\r\n]+/g,' ').trim().slice(0,max);

// The email's subject and body. `details` are lines about the app and device
// only, shown in the email so the sender can read or remove them.
export function problemReport({app,details=[]}={}){
    const name=clean(app,60)||'Pursuit Iron',lines=details.map(d=>clean(d,200)).filter(Boolean);
    return {to:APP_INFO.support,subject:name+' problem',
        body:['What happened:','','','What I expected:','','','How to make it happen again:','','','About the app and device:',name,...lines].join('\n')};
}
export function reportHref(report){
    return 'mailto:'+report.to+'?subject='+encodeURIComponent(report.subject)+'&body='+encodeURIComponent(report.body.replace(/\n/g,'\r\n'));
}
