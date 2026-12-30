package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.engine.PlainReason
import org.junit.Assert.assertEquals
import org.junit.Test

class PlainReasonTest {
  @Test fun usualCausesReadAsAdvice() {
    assertEquals("a main lift has no set yet, and this program needs one to set its weights", PlainReason.of("STARTING_LOAD_REQUIRED"))
    assertEquals("something changed in the meantime. Try again", PlainReason.of("PLAN_REVIEW_STALE"))
  }

  @Test fun anythingElseKeepsItsCodeForAReport() {
    assertEquals("something stopped it. If it keeps happening, report it in Help and about (some new reason)", PlainReason.of("SOME_NEW_REASON"))
    assertEquals("something stopped it. Try again", PlainReason.of(null))
  }
}
