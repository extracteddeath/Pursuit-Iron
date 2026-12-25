// Strength lifts (prototype StrengthPriorities, builder step 5). The athlete
// picks which of the big four run as main lifts, how important each is and how
// often per week. The engine takes this as builder `anchors`; the rules are the
// shared engine's (rewrite-engine/main-lifts.mjs), so both apps place them alike.
export {LIFTS,IMPORTANCE,defaultLift,defaultLifts,placeLifts} from '../../rewrite-engine/main-lifts.mjs';
export {effectiveBuilderLifts as effectiveLifts} from '../../rewrite-engine/builder-request.mjs';
