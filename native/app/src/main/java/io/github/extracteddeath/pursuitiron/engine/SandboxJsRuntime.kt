// Pursuit Iron — engine/SandboxJsRuntime.kt
//
// Runs the shared engine bundle in Jetpack's JavaScriptEngine (an isolated V8
// from the device's WebView). One isolate holds the engine for the app's life.
package io.github.extracteddeath.pursuitiron.engine

import android.content.Context
import androidx.concurrent.futures.await
import androidx.javascriptengine.IsolateStartupParameters
import androidx.javascriptengine.JavaScriptIsolate
import androidx.javascriptengine.JavaScriptSandbox
import iron.shared.JsRuntime

class SandboxJsRuntime private constructor(
  private val sandbox: JavaScriptSandbox,
  private val isolate: JavaScriptIsolate,
) : JsRuntime {
  override suspend fun evaluate(script: String): String = isolate.evaluateJavaScriptAsync(script).await()

  override fun close() {
    isolate.close()
    sandbox.close()
  }

  companion object {
    /** Why this device can't run the engine, or null when it can. */
    fun unsupportedReason(sandbox: JavaScriptSandbox): String? = when {
      !sandbox.isFeatureSupported(JavaScriptSandbox.JS_FEATURE_PROMISE_RETURN) -> "PROMISE_RETURN"
      !sandbox.isFeatureSupported(JavaScriptSandbox.JS_FEATURE_EVALUATE_WITHOUT_TRANSACTION_LIMIT) -> "LARGE_SCRIPTS"
      else -> null
    }

    suspend fun create(context: Context): SandboxJsRuntime {
      if (!JavaScriptSandbox.isSupported()) throw UnsupportedEngineException("WEBVIEW_JAVASCRIPT_SANDBOX")
      val sandbox = JavaScriptSandbox.createConnectedInstanceAsync(context.applicationContext).await()
      unsupportedReason(sandbox)?.let { sandbox.close(); throw UnsupportedEngineException(it) }
      val params = IsolateStartupParameters()
      if (sandbox.isFeatureSupported(JavaScriptSandbox.JS_FEATURE_ISOLATE_MAX_HEAP_SIZE)) params.maxHeapSizeBytes = 512L * 1024 * 1024
      return SandboxJsRuntime(sandbox, sandbox.createIsolate(params))
    }
  }
}

class UnsupportedEngineException(val feature: String) : Exception("Shared engine unsupported on this device: $feature")
