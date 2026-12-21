// :app — Pursuit Iron's Compose UI.
//
// The screens under ui/ are the definitive Android design. This module is the UI:
// it displays what the engine decides and records what the lifter does. model/
// holds the UI's state shapes and the preview rules that stand in until each
// engine feature is connected (native/ENGINE-MAP.md). State is saved on device by
// data/StateStore.kt.
plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.kotlin.compose)
  alias(libs.plugins.kotlin.serialization)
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
  testOptions { unitTests.isReturnDefaultValues = true }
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
  implementation(libs.kotlinx.serialization.json)

  testImplementation(libs.junit)

  debugImplementation(libs.androidx.compose.ui.tooling)
}
