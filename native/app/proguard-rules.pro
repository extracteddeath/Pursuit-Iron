# R8 is on for release builds. kotlinx.serialization, Compose and androidx bring
# their own rules; these are the app's.

# Line numbers in crash reports, readable with the build's mapping.txt.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# A problem report names the error that stopped the training engine
# (engine/EngineHost.kt), so errors keep their names.
-keepnames class * extends java.lang.Throwable
