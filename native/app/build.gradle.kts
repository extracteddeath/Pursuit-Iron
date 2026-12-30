// :app — Pursuit Iron's Compose UI.
//
// The screens under ui/ are the definitive Android design. This module is the UI:
// it displays what the engine decides and records what the lifter does. model/
// holds the UI's state shapes and the preview rules that stand in until each
// engine feature is connected (native/ENGINE-MAP.md). State is saved on device by
// data/StateStore.kt.
import javax.inject.Inject

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.kotlin.compose)
  alias(libs.plugins.kotlin.serialization)
}

// The shared engine: the web engine itself (rewrite-engine/), bundled into
// assets/pursuit-engine.js on every build so the app always carries the
// current engine. Needs Node.js and `npm ci` at the repository root.
abstract class BuildSharedEngine : DefaultTask() {
  @get:InputFiles @get:PathSensitive(PathSensitivity.RELATIVE) abstract val sources: ConfigurableFileCollection
  @get:Internal abstract val repo: DirectoryProperty
  @get:OutputDirectory abstract val outputDir: DirectoryProperty
  @get:Inject abstract val exec: ExecOperations
  @TaskAction fun run() {
    val out = outputDir.file("pursuit-engine.js").get().asFile
    exec.exec {
      workingDir = repo.get().asFile
      commandLine("node", "scripts/build-shared-engine.mjs", out.absolutePath, "--minify")
    }
  }
}
// The exercise library, written from the same engine's catalog.
abstract class BuildExerciseCatalog : DefaultTask() {
  @get:InputFiles @get:PathSensitive(PathSensitivity.RELATIVE) abstract val sources: ConfigurableFileCollection
  @get:Internal abstract val repo: DirectoryProperty
  @get:OutputDirectory abstract val outputDir: DirectoryProperty
  /** Searches and what the engine finds, for the tests; not in the app. */
  @get:OutputFile abstract val searches: RegularFileProperty
  @get:Inject abstract val exec: ExecOperations
  @TaskAction fun run() {
    val out = outputDir.file("exercise-catalog.json").get().asFile
    exec.exec {
      workingDir = repo.get().asFile
      commandLine("node", "native/tools/exercise-catalog.mjs", out.absolutePath, searches.get().asFile.absolutePath)
    }
  }
}
val repoRoot = rootDir.resolve("..")
val buildExerciseCatalog = tasks.register<BuildExerciseCatalog>("buildExerciseCatalog") {
  repo.set(repoRoot)
  sources.from(repoRoot.resolve("rewrite-engine"), repoRoot.resolve("modules/next-engine"), repoRoot.resolve("native/tools/exercise-catalog.mjs"))
  outputDir.set(layout.buildDirectory.dir("generated/exerciseCatalog"))
  searches.set(layout.buildDirectory.file("generated/exercise-searches.json"))
}
val buildSharedEngine = tasks.register<BuildSharedEngine>("buildSharedEngine") {
  repo.set(repoRoot)
  sources.from(repoRoot.resolve("rewrite-engine"), repoRoot.resolve("modules/next-engine"), repoRoot.resolve("scripts/build-shared-engine.mjs"))
  outputDir.set(layout.buildDirectory.dir("generated/sharedEngine"))
}
androidComponents {
  onVariants { variant ->
    variant.sources.assets?.addGeneratedSourceDirectory(buildSharedEngine, BuildSharedEngine::outputDir)
    variant.sources.resources?.addGeneratedSourceDirectory(buildExerciseCatalog, BuildExerciseCatalog::outputDir)
  }
}
tasks.withType<Test>().configureEach {
  dependsOn(buildSharedEngine, buildExerciseCatalog)
  systemProperty("pursuit.exercise.searches", layout.buildDirectory.file("generated/exercise-searches.json").get().asFile.absolutePath)
  systemProperty("pursuit.engine.bundle", layout.buildDirectory.file("generated/sharedEngine/pursuit-engine.js").get().asFile.absolutePath)
  maxHeapSize = "2g"
  // Each test class runs its own copy of the engine, so classes can share the cores.
  maxParallelForks = 3
  testLogging {
    events("passed", "failed")
    exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
    showStandardStreams = true
  }
}

android {
  namespace = "io.github.extracteddeath.pursuitiron"
  compileSdk { version = release(37) { minorApiLevel = 0 } }

  defaultConfig {
    applicationId = "io.github.extracteddeath.pursuitiron"
    minSdk = 26
    targetSdk = 37
    // An app file's number grows from file to file, so Android installs each one
    // over the one before. A file for a release is numbered from the Pursuit Iron
    // build (1176 is 117600) and named for it (4.0.0.1176); one made without a
    // build number keeps its CI run's (0.1.317). Other builds stay at 1.
    val build = System.getenv("PI_APP_BUILD")?.toIntOrNull()
    versionCode = build ?: 1
    versionName = System.getenv("PI_APP_VERSION_NAME") ?: "0.1.${build ?: 0}"
  }

  // Release builds are signed with the Play upload key when CI provides it.
  // Without the variables a release build is left unsigned, never signed with a
  // throwaway key. Other debug builds use the standard Android debug keystore.
  signingConfigs {
    val keystore = System.getenv("PI_UPLOAD_KEYSTORE")
    if (keystore != null) {
      create("upload") {
        storeFile = file(keystore)
        storePassword = System.getenv("PI_UPLOAD_STORE_PASSWORD")
        keyAlias = System.getenv("PI_UPLOAD_KEY_ALIAS") ?: "upload"
        keyPassword = System.getenv("PI_UPLOAD_KEY_PASSWORD")
      }
    }
    // The app file Haiden installs by hand keeps one key from build to build
    // (native/tools/app_key.py), so a new file goes over the old one.
    val appKey = System.getenv("PI_APP_KEYSTORE")
    if (appKey != null) {
      create("appFile") {
        val password = file(System.getenv("PI_APP_PASSWORD_FILE")).readText()
        storeFile = file(appKey)
        storeType = "PKCS12"
        storePassword = password
        keyAlias = "app"
        keyPassword = password
      }
    }
  }

  buildTypes {
    debug {
      signingConfigs.findByName("appFile")?.let { signingConfig = it }
    }
    // R8 removes unused code and resources and shortens names. A build's map from
    // the short names back (outputs/mapping/release/mapping.txt) goes with it to
    // the Play Store, so crash reports there stay readable.
    release {
      isMinifyEnabled = true
      isShrinkResources = true
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
      signingConfigs.findByName("upload")?.let { signingConfig = it }
    }
    // The release build as it is, but signed with the debug key so an emulator can
    // install it: CI walks it to show that shrinking broke nothing. Never handed out.
    create("shrunk") {
      initWith(getByName("release"))
      signingConfig = signingConfigs.getByName("debug")
      matchingFallbacks += "release"
    }
  }
  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }
  buildFeatures {
    compose = true
  }
  testOptions { unitTests.isReturnDefaultValues = true }
}

dependencies {
  implementation(project(":engine-js"))
  implementation(project(":ui-shared"))
  implementation(libs.androidx.javascriptengine)
  implementation(libs.androidx.concurrent.futures.ktx)

  implementation(platform(libs.androidx.compose.bom))
  implementation(libs.androidx.activity.compose)
  implementation(libs.androidx.compose.material.icons.core)
  implementation(libs.androidx.compose.material.icons.extended)
  implementation(libs.androidx.compose.material3)
  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.compose.ui.graphics)
  implementation(libs.androidx.compose.ui.tooling.preview)
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.lifecycle.runtime.compose)
  implementation(libs.androidx.lifecycle.runtime.ktx)
  implementation(libs.androidx.lifecycle.viewmodel.compose)
  implementation(libs.kotlinx.coroutines.android)
  implementation(libs.kotlinx.coroutines.core)
  implementation(libs.kotlinx.serialization.json)

  testImplementation(libs.junit)
  // Runs the real engine bundle in GraalJS through the same bridge (EngineBuilderTest).
  testImplementation(testFixtures(project(":engine-js")))

  debugImplementation(libs.androidx.compose.ui.tooling)
}
