# Saved-week sharing

PI3 stores a versioned checksummed snapshot of ordinary saved prescriptions, ordering and supported exercise groups. No actuals, gym identity, personal notes or training maxes are transferred. A receiving athlete explicitly chooses equipment, repeat-week count, warmups, session limit and schedule. Import creates independent slot IDs through the usual reviewed plan transaction and undo; local loads require independent calibration/history. The portable format is not a full cycle export.

PI2 compatibility reads plain or bounded deflate-raw payloads with their original checksum, requires explicit canonical mapping and missing prescription/timing completion, and refuses unsupported/unknown rows rather than dropping them. Existing encoded sets, reps, effort and rest cannot be changed during conversion. Original sender omissions cannot be recovered; the old format may already have omitted custom exercises. New repeat length and phase are explicit, not silently inferred from the old goal/length. No legacy generation fallback.

PI3 kernel and scheduled workout/progression verified 7ab3c65ce818f40fee4c7bcd13a41286a600e230, workflow 47441946972 (437/437, all six jobs). PI2 integrated tests and browser sharing journey are pending exact-head verification. Specialized protocols, full cycle sharing, custom exercise mapping, UI and Kotlin parity remain open. No production activation.


## Verified full-cycle formats
PI4 ordinary fixed programs and cycles preserve every saved week and stable anonymous day/slot lineage. Verified 450/450 at ab3f079, workflow 47446707299, including durable browser import, cold reopen and undo.

PI5 explicitly selected specialized sharing preserves canonical straight and top/backoff strength curves and their peak taper, with recipient-owned calibration. Complete five-week scheduled execution verified b3d16fc (47447753570, 452/452); recovery snapshots require a retained adjacent predecessor and reduced effort. Direct productive restoration after peak, event-linked and continuous plans remain outside the supported format.

Canonical myo-reps, drop-set and lengthened-partial descriptors require receiving-athlete consent and eligible experience, reserve full extension timing, reject conflicting pairs, and retain local adverse-extension hold behavior. Verified f69afc4 (47448416474, 453/453).

Canonical percentage loading tables are reconstructed from descriptors, never copied with personal training maxes. New plans require explicit recipient consent and an empty registered-basis ledger, independent basis approval, full block lineage and chronological actuals. Complete 5/3/1 four-week import, training-max registration, issuance, completion and deload verified ab5c7ef (47461260915, 454/454, all six jobs). Other supported table shapes, shared-basis groups and protocol renewal combinations still need dedicated import/execution acceptance; table validation alone is not proof of those journeys. Custom exercise mapping and actual production UI integration remain outstanding. No production activation.
