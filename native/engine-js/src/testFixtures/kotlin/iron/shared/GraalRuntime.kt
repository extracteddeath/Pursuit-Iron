package iron.shared

import org.graalvm.polyglot.Context
import org.graalvm.polyglot.Engine

/** JsRuntime on GraalJS for JVM tests: a bare engine like the device's (no browser globals). */
class GraalRuntime : JsRuntime {
  private val engine = Engine.newBuilder("js").option("engine.WarnInterpreterOnly", "false").build()
  private val context = Context.newBuilder("js").engine(engine).option("js.ecmascript-version", "2022").build()

  override suspend fun evaluate(script: String): String {
    context.eval("js", "globalThis.__out = undefined;")
    context.getBindings("js").putMember("__script", script)
    // Indirect eval keeps the bundle in the global scope. Promise jobs run to
    // completion before eval returns, as all engine work is in-process.
    context.eval("js", "Promise.resolve((0, eval)(globalThis.__script)).then(v => { globalThis.__out = String(v); }, e => { globalThis.__out = JSON.stringify({error: 'HOST_JS_ERROR', message: String(e && e.stack || e)}); });")
    val out = context.getBindings("js").getMember("__out")
    check(out != null && out.isString) { "Engine call did not settle" }
    return out.asString()
  }

  override fun close() { context.close(); engine.close() }
}
