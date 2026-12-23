// :engine-js — the bridge to the shared engine. The native app runs the web
// engine itself (rewrite-engine/, bundled by scripts/build-shared-engine.mjs)
// in an on-device JavaScript engine; this module is the Kotlin side of that:
// SharedEngine talks to any JsRuntime with JSON and saves what the engine
// commits. Plain Kotlin/JVM, no Android dependency. Its tests run the real
// bundle in GraalJS, so a broken bridge fails the native build.
plugins {
  alias(libs.plugins.kotlin.jvm)
  alias(libs.plugins.kotlin.serialization)
  `java-test-fixtures`
}

kotlin {
  jvmToolchain(17)
}

dependencies {
  implementation(libs.kotlinx.coroutines.core)
  implementation(libs.kotlinx.serialization.json)
  testImplementation(libs.junit)
  // GraalRuntime and MemoryStore are test fixtures, so :app's tests can run the
  // real bundle through the same bridge.
  testFixturesApi(libs.graal.polyglot)
  testFixturesApi(libs.graal.js)
}

// The bundle is built from the repository's engine sources, never copied.
val sharedEngineBundle = layout.buildDirectory.file("shared-engine/pursuit-engine.js")
val buildSharedEngine by tasks.registering(Exec::class) {
  val repo = rootDir.resolve("..")
  workingDir = repo
  inputs.dir(repo.resolve("rewrite-engine"))
  inputs.dir(repo.resolve("modules/next-engine"))
  inputs.file(repo.resolve("scripts/build-shared-engine.mjs"))
  outputs.file(sharedEngineBundle)
  commandLine("node", "scripts/build-shared-engine.mjs", sharedEngineBundle.get().asFile.absolutePath)
}
tasks.test {
  dependsOn(buildSharedEngine)
  systemProperty("pursuit.engine.bundle", sharedEngineBundle.get().asFile.absolutePath)
  maxHeapSize = "2g"
  testLogging {
    events("passed", "failed")
    exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
  }
}
