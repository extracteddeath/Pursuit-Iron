// Direct working sets per building week for each muscle, from the engine
// programming spec (docs/ENGINE_PROGRAMMING_SPEC.md, "Direct work and the
// minimum for each muscle"): Maintain, then review floor / initial target for
// novice, intermediate and advanced. Product starting values for healthy
// adults, not biological thresholds. A muscle not listed has no compulsory
// direct sets. Minimalist settings take three quarters of each value.
export const DIRECT_FLOORS=Object.freeze({
    chest:[3,[4,6],[6,8],[8,10]],
    lats:[2,[2,4],[4,6],[6,8]],
    upper_back:[2,[2,4],[4,6],[6,8]],
    side_delts:[2,[2,4],[4,6],[6,8]],
    rear_delts:[2,[2,3],[3,5],[4,6]],
    biceps:[2,[2,4],[4,6],[6,8]],
    triceps:[2,[2,4],[4,6],[6,8]],
    quads:[3,[4,6],[6,8],[8,10]],
    hamstrings:[2,[2,4],[4,6],[6,8]],
    glutes:[2,[2,4],[4,6],[6,8]],
    calves:[2,[2,4],[4,6],[6,8]]
});
const LEVEL={novice:1,intermediate:2,advanced:3};
// [floor, target] in sets for one muscle, or null where none applies.
export function directFloor(muscle,{experience,volumeApproach,priority}){
    const row=DIRECT_FLOORS[muscle],level=LEVEL[experience];
    if(!row||!level)return null;
    const scale=volumeApproach==='minimalist'?.75:1;
    const [floor,target]=priority==='maintenance'?[row[0],row[0]]:row[level];
    return [floor*scale,target*scale];
}
