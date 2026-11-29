# M235 — Engine Verification 2.0

M235 verifies the M234 / Build 823 / Pursuit Engine 0.65.6 candidate. It does not change training behavior, engine version, app version, cache identity, or build number.

## Verification layers

1. **Deterministic property matrix** — the established 13 generation scenarios and one alternate seed per scenario are checked for finite numeric state, valid prescriptions, positive bounded set counts, unique session/slot identities, supported phases, equipment feasibility, barbell limits, session time limits, immutable caller configuration, passing audits, and same-seed determinism.
2. **Version differential** — the original 13 Build 816 / Engine 0.64.16 projection hashes remain the compatibility baseline. Current M234 output must match every certified sessions + weekly prescriptions + cells + volume + week-plan hash unless an intentional behavior change explicitly refreshes the baseline.
3. **Historical replay** — a six-exposure owned history is replayed in forward order, reverse order, JSON round-trip form, and equivalent kg units. Unrelated-program history must remain excluded. The replay pins comparable evidence, success count, dose behavior, frequency, recovery state, capacity scale, and positive progression velocity.
4. **Mutation kills** — the test creates ephemeral source mutants beside the real modules, imports them, proves they compile, and requires the verification assertions to kill them. The first mutant removes candidate hard-constraint filtering. The second removes active-program history scoping. Temporary mutant files are deleted in the same run.
5. **Performance budgets** — the 13 certified baseline generations are measured with a 30,000 ms aggregate ceiling and an 8,000 ms per-scenario ceiling. These are regression tripwires, not phone-performance claims; the historical M205 comparison measured the same 13-case family at roughly 2.37 s total on its original environment.

## Verified evidence

Behavior-bearing M235 verification commit: `94377683c45d8449d1eec5488d76664fcb781822`.

- Verification 2.0: **26/26 deterministic property cases**, **13/13 Build 816 differentials**, stable historical replay, and **2/2 semantic mutation kills**.
- Measured generation benchmark on the GitHub Ubuntu runner: **1,852.2 ms aggregate** across the 13 certified baseline scenarios; **479.2 ms slowest scenario**.
- Permanent adaptation group: **30 gates passed**, including the complete M224–M235 chain.
- Engine contracts: generation, adaptation, and quality groups passed.
- Release integrity passed.
- Phone/offline integrity passed all 12 browser gates, including the M232 live-autoregulation gate and the longer PWA/update and Android-lifecycle gates.
- Independent engine audit passed export, standalone parity, source-identity checks, independent regressions, and artifact publication.

## Version policy

The historical differential line is Build 816 / Engine 0.64.16 and the current verified line is Build 823 / Engine 0.65.6. A 0.66.x engine does not exist in this repository yet, so M235 does not fabricate a 0.66 baseline. The next engine-minor line must add its own explicit differential/replay baseline before replacing the M235 current-line assertion.

## Promotion rule

M235 is complete only when the permanent engine-contract runner, release integrity, phone/offline integrity, and independent engine audit pass on the finalized M235 head. `main` remains unchanged until the verified engineering candidate is deliberately promoted.


## Build 860 corrected baseline — Engine 0.65.7

Version assertions move to 0.65.7 and last-five compatibility 0.65.3–0.65.7 for the documented loading, dose and transition corrections. All original M235 property, golden-projection, deterministic, finite-tree and module-graph gates remain. No golden fixtures are regenerated. Only the separately identified redundant-family M230 fragment fingerprint changes, with a new adversarial conservation check. See `B860_SELECTED_IMPROVEMENTS_AUDIT.md`.


## R22 reviewed display-label differential (PR #1215)

Exact base `d8c9efa7366d99b9bbde4c145ab7a7e994b313be`, candidate `492021a9b52b432a6cd6b65ef928b310d5c3d264`, draft adaptation job `141179052692`. All 13 base hashes matched their original golden. Recursive full projection comparison identified 30 differences exclusively in session name suffix capitalization (Back Squat, Deadlift, Overhead Press); the remaining fixture was byte-identical. Sessions' exercise objects, all week prescriptions, cells, volume and week-plan fields were unchanged. The new golden retains strict SHA-256 verification of the complete projection. The optional exact-base diagnostic now independently asserts the predecessor hash and accepts only those exact label changes; no broad field exclusion or normalization is used.

| Fixture | Previous SHA-256 | Reviewed SHA-256 | Label changes |
|---|---|---|---:|
| full_body-0 | `9410d77f157766b3d0572cee6c4b1831f5417bae189a4f48afb02f3a3f2f2b93` | `24cf99687b2f50c9194c7b25ac7e07adf201c118bd809fddecc59485303e6f5c` | 2 |
| full_body-1 | `4f520f37cfdb2dd7f3dcd0af0a32225eb632562e3ea5f8e16c6d81593f5f08b7` | `7e4bdd44fd465bd1dfa21d93228eb9b24d57ba97cf2508eb8abfc57dc3896a2f` | 3 |
| upper_lower-2 | `8f116191a19f259741c5b9b5a10b31ba6e2b549e1d95b185ff63f5d5199be09a` | `81bd549a9d2e8c2ca1f06a86caa82bd2ddec29096245bf7ddd6b818a2884aef8` | 3 |
| ulppl-3 | `1bd010e51e54018bf5aadd1271eac0d9e85f1a1b0d5d8986d1ea860f874d71bd` | `cfc2af66d891ae4c304f97d07696616de0395a83df55a57a788c81c4932ce520` | 3 |
| ppl-4 | `750e43ce323add1c50a83c53cb59c327115883ebdf082e709eafbb4c85bf1084` | `7192c561893b63c71c5e2589b4ede67929c200b4bd3d29edb7587745794b524b` | 3 |
| full_body_patterns-5 | `41965bb952cdee9ce116e22f041566533d0491a7a8ba817e105cf1c3787eb664` | `6a65cb40675a8bfad5fdcdbd50c7bf5db2fd2ba3f2de66d2d42da3e2470c718e` | 3 |
| strength_fb-6 | `9e99ec1120c49abaf81b594716a7187d28aaff0bd5cf3c0f380700575f19a3fc` | `e652d4f545c3da0345aec088cc93e1ddf5038a5fef26a02355bc1e2153f1d04f` | 1 |
| ulppl-7 | `ba284b604255723393ed94341a5195724b99ce1ed4e63189526ca2a075d239bb` | `ba284b604255723393ed94341a5195724b99ce1ed4e63189526ca2a075d239bb` | 0 |
| upper_lower-8 | `f2e45785897538af4360b98d803af3b3fddde718fc806bdd0b61cf09f50dd377` | `3c458ec03fac11ccacdff94f0893eaefb54b3f667a7bfe3cec2de7f552ccb7cb` | 3 |
| full_body-9 | `9410d77f157766b3d0572cee6c4b1831f5417bae189a4f48afb02f3a3f2f2b93` | `24cf99687b2f50c9194c7b25ac7e07adf201c118bd809fddecc59485303e6f5c` | 2 |
| ppl-10 | `4942f0c62098ca779da9a7fd539737810762bb57f58a3e544f87c62e02d6b961` | `6d4e19159e64778bd017765f0aa45ac6fe39798e905bd13ee3c021ade44e412c` | 3 |
| full_body-11 | `0bb3d7cdc2c8f163b2bb5027e198ba1162c109e16fa62296bac1b30d9513ac44` | `e08ed69010add4dfc3b1871a02da9bef932d77da61f1df6846f88d28661324b3` | 1 |
| ulppl-12 | `9e1565945002264de728529f2f692f99ce21bbeeaa2cb95aaff13bcdd65b97c6` | `7514ddea4dc43f211a757f9451c9110584ac195030fc2b40cec40683d84c8e2e` | 3 |
