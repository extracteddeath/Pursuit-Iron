# Phase programming verification, 2026-12-30

The test branch uses Android draft 70c0dacb. Web draft 8a917637 has the same shared engine. Web 4a2b3e60 adds a packaging dependency install. All data here is synthetic.

Run `node rewrite-engine/program-grid.mjs` or pass a zero-based shard and count, e.g. `0 8`. Collect stdout as JSON lines across all shards. Each process exits nonzero for unresolved creation, a failed check or a core quality finding. Check the row count and uniqueness even when running in parallel.

The grid crosses 51 split and frequency choices with three modes (0 single program, 1 cycle, 2 continuous) and three goals (0 hypertrophy, 1 strength, 2 powerbuilding). The advanced full-gym profile uses 120 minutes and up to four barbell visits. The builder normalizes named programs, so multiple selections can lead to the same method.

| Mode | No findings | Warnings only | Core findings | Incompatible |
| --- | ---: | ---: | ---: | ---: |
| Program | 119 | 19 | 8 | 7 |
| Cycle | 83 | 43 | 9 | 18 |
| Continuous | 69 | 32 | 0 | 52 |
| Total | 271 | 94 | 17 | 77 |

A pass with nonempty rules has warnings. The 382 generated plans were saved, reloaded and independently checked across 2,860 weeks and 12,206 planned sessions. This checks estimated time and written constraints. It does not measure workout duration, actual recovery or renewal. Extras count planned rows, not completed techniques. The 77 incompatible requests were refused during normalization.

Review 12 named 5/3/1 cases against the intended fourth-week deload, alternating upper/lower for a missing pull and changes between weeks, three five-day cycles for phase volume order, and the three-day glute program for low side-delt work. Keep all findings until adjudicated.

Run `node rewrite-engine/restricted-grid.mjs` for eight tighter profiles. Both 75-minute ULPPL cases fit but flag push/pull balance. The one-barbell PHUL request is incompatible.

Run `node rewrite-engine/post-peak-replay.mjs` separately. It reopens the synthetic workspace before each workout and checks the actual saved week and day. It requires a next-block proposal and preserves finished history. The current failure occurs after all 48 sessions. With phase permission enabled the three-day peak exit fails roster comparison. With permission disabled the engine requests maintenance directly. Both then attempt to match a five-day productive template to a three-day taper and return RENEWAL_CONSTRUCTION_UNRESOLVED. Do not relax roster checks globally or treat a taper as the new productive baseline.

No release or replacement is recommended.
