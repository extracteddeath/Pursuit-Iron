// :engine — the portable training engine as a plain Kotlin/JVM library.
//
// Source of truth is ../../native-portable/src (package iron.portable). Those files
// are written against the web rewrite engine (rewrite-engine/*.mjs) and are checked
// against its exported fixtures by .github/workflows/iron-native-portable.yml.
// Nothing here may use Android or desktop-only JDK APIs; check.sh enforces that
// by compiling the same sources against android.jar with -no-jdk.
plugins {
  alias(libs.plugins.kotlin.jvm)
}

kotlin {
  jvmToolchain(17)
}

sourceSets {
  main {
    kotlin.srcDir(rootDir.resolve("../native-portable/src"))
  }
}
