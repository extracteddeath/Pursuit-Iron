#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
sdk="${1:-${ANDROID_HOME:?Set ANDROID_HOME or pass the platform android.jar}/platforms/android-35/android.jar}"
test -f "$sdk"
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
kotlinc -no-jdk -classpath "$sdk" native-portable/src/*.kt native-portable/android/*.kt -d "$temp/iron.jar"
test -s "$temp/iron.jar"
echo IRON_ANDROID_PLATFORM_COMPILE_OK
