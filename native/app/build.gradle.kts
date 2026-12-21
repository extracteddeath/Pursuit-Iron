// :app — Pursuit Iron's Compose UI.
//
// The screens under ui/ are the definitive Android design. Training decisions come
// from :engine; model/ in this module holds the UI's own state shapes and the
// screen-side engines that have not been replaced by :engine yet (see
// native/ENGINE-MAP.md for which is which).
plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.kotlin.compose)
}

android {
  namespace = "io.github.extracteddeath.pursuitiron"
  compileSdk { version = release(37) { minorApiLevel = 0 } }

  defaultConfig {
    applicationId = "io.github.extracteddeath.pursuitiron"
    minSdk = 26
    targetSdk = 37
    versionCode = 1
    versionName = "0.1.0"
  }

  // Release builds are signed with the Play upload key when CI provides it.
  // Without the variables a release build is left unsigned, never signed with a
  // throwaway key. Debug builds use the standard Android debug keystore.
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
  }

  buildTypes {
    release {
      isMinifyEnabled = false
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
      signingConfigs.findByName("upload")?.let { signingConfig = it }
    }
  }
  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }
  buildFeatures {
    compose = true
  }
}

dependencies {
  implementation(project(":engine"))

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

  testImplementation(libs.junit)

  debugImplementation(libs.androidx.compose.ui.tooling)
}
