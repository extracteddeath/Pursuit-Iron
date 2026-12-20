# Release signing policy proposal — not approved for production

Current state: ephemeral CI Ed25519 signatures, loopback-only packages, external rehearsal key, explicit local router descriptor. No deployment or production trust root exists. Approval of this proposal is separate from approval to publish or migrate data.

## Trust and authority

1. Provision the initial public trust root through a trusted, independently verified installation channel. The downloaded update must never introduce its own root key. Keep private material outside source control, browser storage and ordinary CI jobs; sign only in an explicitly approved restricted release-signing environment.
2. Keep stable and experimental release sequence authority distinct. A reviewed channel change must name the target channel, exact release identity and supported schema; never treat a lower-sequence candidate as a routine update. Preserve monotonic accepted release metadata through rollback. Rollback grants only exact retained code execution, not authority to accept older downloads.
3. Sign a canonical release manifest covering channel, approved origin, source commit, sequence, schema compatibility, complete file inventory, release identity and key identity. Verify all assets before selecting code. Require independently reviewed source/CI acceptance and exact manifest digest before signing or distribution.
4. Rotate keys with a separately signed trust-transition statement authorized by the existing trust root, identifying successor public key, applicable channels, monotonic trust epoch and validity interval. Require independent approval and a recoverable offline verification path; refuse unknown or revoked keys. Root compromise needs an independent authenticated recovery channel, never trust a self-asserted replacement key.
5. Serve immutable release files and worker scripts from an authenticated, controlled distribution origin. Preflight script hashing cannot bind the browser's subsequent service-worker registration fetch; a worker's self-reported identity is not independent proof of bytes. The deployed root and worker distribution must be reviewed as part of the trust boundary.
6. A code-only rollback must retain the exact independently trusted incumbent manifest and bytes and verify the current workspace schema and boot authority. If an emergency revocation makes retained code untrusted, stop before training writes and require an approved recovery release; never automatically restore old training data.

## Acceptance before enabling publication

- Independent approval of trust-root provisioning and rotation design; documented custody and recovery procedure.
- Rehearse separate release source commits, channel transitions, revoked key, wrong origin, stale sequence, unknown successor, tampered manifest and unavailable retained code.
- Verify actual distribution origin and immutable worker fetch behavior; verify clean offline boot, automatic rollback and preserved training on physical Android.
- Final disposable migration rehearsal and independent UI acceptance. Separate explicit user authorization for production signing, distribution, migration and replacement of build 1111.

This document is a design proposal, not an implemented production policy. No real signing key or production configuration was created.
