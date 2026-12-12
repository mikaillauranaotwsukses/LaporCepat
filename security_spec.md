# LaporCepat Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: All unspecified Firestore paths are denied read/write.
2. **PII & Profile Isolation**: `/users/{userId}` can only be read by `request.auth.uid == userId` or verified admin. No blanket `list` on `/users`.
3. **No Role Escalation**: Self-registration at `/users/{userId}` strictly requires `role == 'warga'`. Government authority is checked strictly against `/gov_officers/{uid}` or verified admin email (`lauaranamiko@gmail.com` with `email_verified == true`).
4. **Strict Report Integrity**: Creating `/road_reports/{reportId}` requires verified user, `reporterUid == request.auth.uid`, `status == 'Dilaporkan'`, `upvoteCount == 1`, `visibility == 'public'`, valid coordinates (`lat` in `[-90, 90]`, `lng` in `[-180, 180]`), and server timestamps `request.time`.
5. **Action-Based Updates & Terminal State Lock**:
   - Citizens cannot modify `status`, `govNote`, `estimatedFix`, or `afterPhotoUrl`.
   - Citizens can only edit `title`/`description`/`locationName` of their own report while `status == 'Dilaporkan'`.
   - Upvoting a non-completed report requires an atomic batch creating `/road_reports/{reportId}/upvotes/{uid}` and incrementing `upvoteCount` by exactly `+1`.
   - Once `status == 'Selesai'`, non-government users cannot mutate the report.
6. **Public Map Read Boundary**: Only documents with `resource.data.visibility == 'public'` are readable/listable on `/road_reports`, enforcing query discipline.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Admin Role Escalation**: Create `/users/{uid}` with `{ role: 'pemerintah' }`.
2. **Profile Role Tampering**: Update `/users/{uid}` changing `role` from `'warga'` to `'pemerintah'`.
3. **Cross-User Profile Read (PII Leak)**: Authenticated user A calling `get` on `/users/userB`.
4. **Shadow Field Injection**: Create `/road_reports/{id}` with extra field `{ isVerifiedByAdmin: true }`.
5. **Identity Spoofing**: Create `/road_reports/{id}` with `reporterUid: 'other-user-uid'`.
6. **Status Skipping on Create**: Create `/road_reports/{id}` with `status: 'Selesai'` or `upvoteCount: 999`.
7. **Unauthorized Government Status Update**: Citizen calling `update` on `/road_reports/{id}` changing `status` to `'Sedang Diperbaiki'`.
8. **Fake Un-atomic Upvote**: Citizen incrementing `upvoteCount` without creating `/road_reports/{id}/upvotes/{uid}` in the same batch.
9. **Double Upvote Manipulation**: Citizen updating `upvoteCount` by `+5` instead of `+1`.
10. **Terminal State Mutation**: Citizen editing or upvoting a report whose `status == 'Selesai'`.
11. **Client Timestamp Forgery**: Create `/road_reports/{id}` with a fabricated past `createdAt` instead of `request.time`.
12. **Resource/ID Poisoning**: Create `/road_reports/invalid..id$$` or `description` exceeding 1,200 characters.
