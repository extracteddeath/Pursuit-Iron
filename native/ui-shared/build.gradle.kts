// Pursuit Iron — ui-shared: the Compose UI the Android app and the web share.
//
// Compose Multiplatform, two targets: an Android library the app depends on,
// and wasmJs for the browser (`:ui-shared:wasmJsBrowserDistribution` builds
// the web page). Code lives in commonMain unless it needs the platform.
import org.jetbrains.kotlin.gradle.ExperimentalWasmDsl

plugins {
  alias(libs.plugins.kotlin.multiplatform)
  alias(libs.plugins.android.kmp.library)
  alias(libs.plugins.kotlin.compose)
  // Adds the Skia runtime (skiko) the web page needs next to the app's wasm.
  alias(libs.plugins.compose.multiplatform)
}

kotlin {
  android {
    namespace = "io.github.extracteddeath.pursuitiron.ui.shared"
    compileSdk = 37
    minSdk = 26
  }

  @OptIn(ExperimentalWasmDsl::class)
  wasmJs {
    browser {
      commonWebpackConfig { outputFileName = "pursuit-ui.js" }
    }
    binaries.executable()
  }

  sourceSets {
    commonMain.dependencies {
      implementation(libs.cmp.runtime)
      implementation(libs.cmp.foundation)
      implementation(libs.cmp.ui)
      implementation(libs.cmp.material3)
      implementation(libs.cmp.icons.extended)
    }
    wasmJsMain.dependencies {
      implementation(libs.kotlinx.coroutines.core)
      implementation(libs.kotlinx.browser)
    }
    androidMain.dependencies {
      implementation(libs.androidx.core.ktx)
    }
    // The web page loads the app's own font files (app/src/main/res/font).
    wasmJsMain.get().resources.srcDir("../app/src/main/res/font")
  }
}
