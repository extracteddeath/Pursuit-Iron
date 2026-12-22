import {CLUB_TIERS_LB} from '../../rewrite-engine/strength-club.mjs';
// Club tiers are defined in pounds, regardless of the user's displayed load.
// Actual membership requires every lift and engine-verified reached tiers.
export function strengthClubValues(club,mode='lifted'){
    const ready=club?.status==='strength_club_review'&&['lb','kg'].includes(club.unit)&&
        Number.isFinite(club.totalLb)&&Number.isFinite(club.total)&&Number.isFinite(club.pct)&&
        Number.isFinite(club.thousandPct)&&Number.isFinite(club.remaining);
    if(!ready)return {ready:false,unit:'lb',total:0,totalLb:0,pct:0,thousandPct:0,next:1000,remaining:0,
        complete:false,hasAny:false,maxedOut:false,reached:[],estimatedTiers:[]};
    const complete=club.complete===true;
    return {ready:true,unit:club.unit,total:club.total,totalLb:club.totalLb,
        pct:Math.max(0,Math.min(100,club.pct)),thousandPct:Math.max(0,Math.min(100,club.thousandPct)),
        next:club.next,remaining:club.remaining,complete,hasAny:club.hasAny===true,maxedOut:complete&&club.maxedOut===true,
        reached:mode==='lifted'&&complete?CLUB_TIERS_LB.filter(t=>club.reached?.includes(t)):[],
        estimatedTiers:mode==='estimated'&&complete?CLUB_TIERS_LB.filter(t=>club.totalLb>=t):[]};
}
export function exactStandardSingle(row,lifts){
    const match=Object.values(lifts??{}).find(x=>x.scope===row?.scope);
    return Number.isFinite(match?.actualSingle?.load)?match.actualSingle.load:null;
}
// The equipment each standard's score uses: the first with a standard of its
// own. A lift read only through a related one (dumbbell RDL, Arnold press)
// needs its own load convention, and selecting it refuses the whole score.
export function standardSelections(choices){
    return Object.fromEntries(Object.entries(choices??{}).map(([id,rows])=>[id,rows.find(r=>!r.crossExerciseEstimate)?.scope]).filter(([,scope])=>scope));
}
