# Shared engine

The native Android app runs the web engine itself. There is one engine:
`rewrite-engine/`. Nothing here is a port.

- `rewrite-engine/shared-host.mjs`: the engine as one object. Open a saved
  workspace, call any session method by name with JSON, and get back the
  result plus, when the call committed, the new envelope to save. It uses the
  web store's workspace rules (`workspace-write-rules.mjs`) and envelope, so a
  saved workspace or backup moves between web and native unchanged.
- `rewrite-engine/shared-host-prelude.js`: fills what a bare JavaScript engine
  lacks (structuredClone, TextEncoder/Decoder, base64, timers, SHA-256 digest,
  random values from host entropy). Encrypted backup (AES-GCM) is not
  available in the bare engine yet.
- `rewrite-engine/shared-host-entry.mjs`: sets `globalThis.PursuitEngine`.
  - `open(savedEnvelopeOrNull, entropyHex, todayOrNull)` → `{"methods":[…], "saved"?:…}`
    (`saved` is the new empty workspace when nothing was saved yet)
  - `call(method, argJsonOrNull, entropyHex)` → `{"result":…, "saved"?:…}`
  - Both return promises of JSON text. `entropyHex` is at least 32 fresh
    secure random bytes from the host.
- `scripts/build-shared-engine.mjs [out.js] [--minify]`: bundles it with esbuild
  into one script (about 5 MB, 3.2 MB minified; the app ships it minified). The native build runs it, and the bundle is
  not committed, so the app always carries the current engine.
- `native-engine/shared-engine.test.mjs`: builds the bundle and runs a whole
  journey (build a program, train a workout, read history, reopen, refuse a
  tampered envelope) in a bare V8 context. CI runs it in
  `.github/workflows/shared-engine.yml`.

Host contract: save `saved` atomically before showing the result, and pass
that envelope to `open` on the next launch. Calls are serial: wait for one to
finish before sending the next.
