package iron.portable

import iron.portable.GuidedBuilder as G

fun testGuidedBuilder(){
    check(G.steps(true).size==4 && G.steps(false).size==6)
    val gym=G.Gym(G.full,BuilderReview.WorkoutRules(1,false,false))
    val band=G.Exercise("band",listOf(setOf("bands")),false,false,setOf("chest"))
    val bench=G.Exercise("barbell_bench",listOf(setOf("barbell","bench")),true,false,setOf("chest","triceps"))
    val leg=G.Exercise("legs",listOf(setOf("machine")),false,false,setOf("glutes","quads"))
    check(!gym.eligible(band) && gym.copy(equipment=G.full+"bands").eligible(band))
    check(gym.search(listOf(bench,band),mapOf("barbell_bench" to "Bench press"),"press")==listOf(bench))
    check(runCatching{gym.confirmSession(listOf(band),false)}.isFailure)
    check(runCatching{gym.confirmSession(listOf(bench,bench),false)}.isFailure)
    check(runCatching{gym.confirmSession(listOf(bench,leg),true)}.isFailure)
    val cycle=BuilderReview.powerbuildingCycle().map{G.Phase(BuilderReview.Block(it.first),it.second)}
    val style=BuilderReview.Style.STRAIGHT_CURVE
    val segments=G.timeline(cycle.mapIndexed{i,b->if(i==0)b.copy(deload=true) else b},style)
    check(segments.first().recovery==6 && segments[1].first==7 && segments.last().last==12 && segments.last().style==style)
    val general=G.Candidate("ulppl",listOf("upper","lower","push","pull","legs"),listOf(bench.direct,leg.direct,bench.direct,bench.direct,leg.direct))
    val required=general.copy(id="pplul",required=listOf(BuilderReview.Anchor(1,bench.id,3,true)))
    fun fits(g:G.Gym)=G.rank(listOf(required,general),g,listOf(bench,leg,band),setOf("chest"),BuilderReview.Duration(75),true,false,false)
    check(fits(gym).first().split=="ulppl")
    check(fits(gym.copy(equipment=setOf("machine"))).last().issue=="required_lift")
    check(fits(gym.copy(rules=BuilderReview.WorkoutRules(0,false,false))).last().issue=="barbell_limit")
    println("IRON_GYM_BUILDER quick, guided, band opt-in, search, rule conflicts, ranking and timeline passed")
}
