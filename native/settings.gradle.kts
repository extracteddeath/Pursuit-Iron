// Pursuit Iron native Android app.
//
// Two modules:
//   :app     Compose UI, view models and Android adapters.
//   :ui-shared  Compose UI shared by the app and the web (Compose Multiplatform:
//            Android library + wasmJs). Screens move here one at a time.
//   :engine  The portable Kotlin training engine. It has no Android dependency
//            and compiles straight from ../native-portable/src, the same files the
//            web engine's parity contracts already check. There is one copy.
pluginManagement {
  repositories {
    google {
      content {
        includeGroupByRegex("com\\.android.*")
        includeGroupByRegex("com\\.google.*")
        includeGroupByRegex("androidx.*")
      }
    }
    mavenCentral()
    gradlePluginPortal()
  }
}

plugins { id("org.gradle.toolchains.foojay-resolver-convention") version "1.0.0" }

dependencyResolutionManagement {
  repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
  repositories {
    google()
    mavenCentral()
  }
}

rootProject.name = "PursuitIron"

include(":app", ":engine", ":engine-js", ":ui-shared")
