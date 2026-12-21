# Pursuit Iron — native Android app

This is the Kotlin and Jetpack Compose version of Pursuit Iron. The screens are the
complete Android UI (Material 3 Expressive) that the web app's next UI follows. The
training engine is the rewrite engine on `draft/m3e-numeric-history-after-b926`.

## Layout

```
native/
  app/      Compose UI, view model and Android adapters
            package io.github.extracteddeath.pursuitiron
    model/      UI state shapes, plus screen-side engines that :engine replaces
    viewmodel/  PursuitViewModel, the single owner of UI state and actions
    ui/theme/   palettes, type, shape, motion and haptics
    ui/components/  shared Expressive components
    ui/screens/     one file per screen or sheet group
  engine/   Gradle module that compiles ../native-portable/src (package iron.portable)
  ENGINE-MAP.md   which screen-side engine maps to which rewrite-engine owner
```

`:engine` does not copy the portable sources. It compiles the same files that
`.github/workflows/iron-native-portable.yml` checks against the web engine's
fixtures, so there is one Kotlin engine on the branch.

## Build

Requirements: JDK 21 and an Android SDK with platform 37.

```
cd native
./gradlew :engine:build          # portable engine only, no Android SDK needed
./gradlew :app:assembleDebug     # debug APK
```

CI runs both on every push to a `native/**` branch (`iron-native-app.yml`) and
uploads the debug APK. It also fails if generator leftovers (old package names,
hashed asset names) come back.

Release signing reads `PI_UPLOAD_KEYSTORE`, `PI_UPLOAD_STORE_PASSWORD`,
`PI_UPLOAD_KEY_ALIAS` and `PI_UPLOAD_KEY_PASSWORD`. Without them a release build is
unsigned. Nothing here publishes.

## Where it stands

- The UI is complete as a design. The data behind it is not real yet: state lives
  in memory, starts from `PursuitSeedData`, and lift history on the detail screen
  is synthetic. Nothing survives a restart.
- Training rules on screen come from screen-side re-implementations in `model/`.
  They have never been checked against the rewrite engine. `ENGINE-MAP.md` lists
  each one and the engine owner that replaces it.
- Requirements come from `rewrite-engine/REMAINING-FEATURE-PORTS.md` and
  `rewrite-engine/WHOLE-APP-QUALITY-REGISTER.md`. This folder does not keep a
  separate roadmap.

## Rules for changes

- Engine decisions belong in `native-portable/src` with a parity test against
  an exported web fixture. Do not add training logic to `app/model`.
- The app calls `:engine`. It never re-derives a number the engine owns.
- UI changes follow ENGINE-UI-COLLABORATION.md. Coordinate on issue #1336.
