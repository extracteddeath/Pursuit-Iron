Saves made by the build 1189 engine (main at c270037c9), for the saved-plan rebuild (plan-document.mjs).
Haiden's 90-minute SekuFit-style ULPPL (10/5/3 weeks), his lifts and creation swaps, made with make-fixtures.mjs:

- c0-created: just created.
- c4-own: then a block swap (Machine Lateral Raise), a ban with swap (Cable Triceps Extension), and Neck Extension added on day 5.
- c6-trained: then the first workout trained. On 1189 the week-7 swap of a lift with an amplifier and a swap after training were refused, so they are not in it.

ROOT=<checkout at 1189> LIFTS="$(cat lifts.json)" OUT=. node make-fixtures.mjs

The additional synthetic saves in other-saves.json were made on dbbbb2060
with ROOT pointing at that checkout and node make-other-fixtures.mjs.
They cover Auto Coach, one fixed program and a hand-written program.
Build 1189 stored hand-written programs as shared imports without a separate
authorship flag. Preserve that distinction when opening existing saves.

Run node rewrite-engine/fixtures/plan-1189/verify-new-cycles.mjs from the
repository root for six fresh 10/5/3 ULPPL drafts. The exercise list can
vary across drafts. Each must pass strict review within 90 minutes.
