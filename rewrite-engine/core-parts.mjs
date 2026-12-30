// The three muscles the catalog lumps together as "core": what one set of a
// trunk lift counts for in each, and how a lifter's choice for them reads as
// the one "core" priority the planner doses by. Imports nothing, so the
// planner, the program audit and the screens can all read it.
export const CORE_PARTS=Object.freeze(['abs','obliques','serratus']);

// Trunk lifts that aren't plain ab work, lift by lift. Everything else the
// catalog calls core bends or braces the trunk forward and is abs.
const CORE=Object.freeze({
    // Turning, side bending and resisting a turn.
    'cable-woodchop':{obliques:1,serratus:.5,abs:.25},woodchopper:{obliques:1,serratus:.5,abs:.25},
    'russian-twist':{obliques:1,abs:.5},'oblique-crunch':{obliques:1,abs:.5},'hanging-oblique':{obliques:1,abs:.5},
    'windshield-wiper':{obliques:1,abs:.5},'side-plank':{obliques:1,abs:.25},'cable-side-bend':{obliques:1},pallof:{obliques:1,abs:.25},
    // Abs first, with a turn or a sway to hold.
    bicycle:{abs:1,obliques:.5},'stir-pot':{abs:1,obliques:.5},'mountain-climber':{abs:1,obliques:.25},
    // The shoulder blade pushed around the ribs.
    'cable-serratus':{serratus:1},'serratus-pushup':{serratus:1},
    // One-sided loads and planks on other lifts: the trunk resists the tilt.
    'suitcase-carry':{obliques:1},copenhagen:{obliques:1},'renegade-row':{obliques:1}});
const BY_REGION=Object.freeze({obliques:{obliques:1,abs:.5},serratus:{serratus:1}});
// A lift of the lifter's own keeps its catalog lift's muscles but not its id.
export const coreSplit=ex=>CORE[ex.id]??BY_REGION[ex.legacySubregion]??
    (ex.custom===true&&/oblique|twist|chop|side (bend|plank)|pallof/i.test(ex.name??'')?BY_REGION.obliques:{abs:1});

// A lift that is for one of the three: a chop for obliques, a protraction for
// serratus, a crunch for abs.
export const partLift=(ex,part)=>ex?.muscles?.core?.credit===1&&coreSplit(ex)[part]===1;

export const FOCUS_LEVELS=Object.freeze(['high','specialization','primary']);
const LEVELS=['maintenance','normal',...FOCUS_LEVELS];
// Obliques and serratus picked as a focus: each gets a lift of its own
// (Haiden, Dec 30: "Yes, its own lift"). Abs already have the crunches.
export const ownLiftParts=(priorities={})=>['obliques','serratus'].filter(k=>FOCUS_LEVELS.includes(priorities?.[k]));
// The planner's own muscles in a lifter's priorities: the highest choice among
// abs, obliques and serratus is core's. One of them set lower lowers core only
// when all three are. Without a choice for them, what is there stands.
export function corePriority(priorities={}){
    const own=CORE_PARTS.filter(k=>Object.hasOwn(priorities,k));
    if(!own.length)return priorities.core;
    const level=Math.max(...CORE_PARTS.map(k=>LEVELS.indexOf(priorities[k]??'normal')));
    return LEVELS[level];
}
export function planningPriorities(priorities={}){
    if(!CORE_PARTS.some(k=>Object.hasOwn(priorities,k)))return priorities;
    const out=Object.fromEntries(Object.entries(priorities).filter(([k])=>k!=='core'&&!CORE_PARTS.includes(k))),core=corePriority(priorities);
    return core==='normal'?out:{...out,core};
}
