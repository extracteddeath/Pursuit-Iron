package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.ui.screens.AboutText
import io.github.extracteddeath.pursuitiron.ui.screens.problemReport
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Test

/** Help and about says the same on Android as on the web (rewrite-engine/app-info.mjs). */
class AboutTextTest {
    private fun node(script: String): String {
        val repo = generateSequence(java.io.File("").absoluteFile) { it.parentFile }.first { it.resolve("rewrite-engine/app-info.mjs").exists() }
        val p = ProcessBuilder("node", "--input-type=module", "-e", script).directory(repo).redirectErrorStream(true).start()
        val out = p.inputStream.bufferedReader().readText()
        check(p.waitFor(30, TimeUnit.SECONDS) && p.exitValue() == 0) { out }
        return out
    }

    @Test fun theWordsMatchTheWeb() {
        val web = node("import {APP_INFO as t} from './rewrite-engine/app-info.mjs';for(const [k,v] of Object.entries(t).sort())console.log(k+'='+v)").trim()
        val here = AboutText::class.java.declaredFields.filter { it.type == String::class.java }.map { "${it.name}=${it.get(null)}" }.sorted().joinToString("\n")
        assertEquals(web, here)
    }

    @Test fun aReportReadsTheSame() {
        val web = node("import {problemReport} from './rewrite-engine/app-info.mjs';const r=problemReport({app:'Pursuit Iron 1',details:['a\\r\\nb','','c']});process.stdout.write([r.to,r.subject,r.body].join('\\n'))")
        val r = problemReport("Pursuit Iron 1", listOf("a\r\nb", "", "c"))
        assertEquals(web, listOf(r.to, r.subject, r.body).joinToString("\n"))
    }
}
