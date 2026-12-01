# Madadgaaar Firestore Security Specification

## 1. Data Invariants
1. A user profile (`users/{userId}`) cannot self-assign `role: "admin"` or `verificationLevel: "cnic_verified"` on creation or update.
2. Private PII (`users/{userId}/private/info`) and Overseas family profiles (`users/{userId}/familyProfiles/{profileId}`) are strictly readable/writable only by the owner (`request.auth.uid == userId`) or a verified Admin.
3. A `task` cannot be created with `requesterUid != request.auth.uid`, and `university` tasks require `universityId` and verified student or CNIC status.
4. `tasks/{taskId}/private/details` (exact street addresses & emergency contacts) is readable only by the task requester, the selected helper on the parent task, or an Admin.
5. `offers` on a task can only be created by an authenticated user who is NOT the requester (`helperUid == request.auth.uid != task.requesterUid`) while the task is in `open`, `offers_received`, or `negotiating` status.
6. Only one helper can be assigned to a task; once `status` reaches `closed`, `cancelled`, or `refunded`, non-admin mutations are blocked (Terminal State Locking).
7. Chat messages (`tasks/{taskId}/messages/{messageId}`) can only be read or written by the task requester, the selected helper, an active offer participant, or an Admin.
8. Reviews can only be submitted by the requester or selected helper of a task whose status is `completed`, `payment_released`, or `closed`.
9. Every `createdAt` and `updatedAt` timestamp must equal `request.time`.
10. Document IDs must match `^[a-zA-Z0-9_\-]+$` and stay `<= 128` characters.

## 2. The "Dirty Dozen" Attack Payloads
1. **Privilege Escalation**: Creating `/users/{uid}` with `role: "admin"`. Expected: `PERMISSION_DENIED`.
2. **Self-Verification Spoof**: Updating `/users/{uid}` with `verificationLevel: "cnic_verified"`. Expected: `PERMISSION_DENIED`.
3. **PII Snooping**: Non-owner reading `/users/{otherUid}/private/info`. Expected: `PERMISSION_DENIED`.
4. **Family Address Leak**: Non-assigned helper reading `/tasks/{taskId}/private/details`. Expected: `PERMISSION_DENIED`.
5. **Identity Spoofing on Task**: Creating `/tasks/{taskId}` with `requesterUid: "someone_else"`. Expected: `PERMISSION_DENIED`.
6. **Self-Bidding**: Requester creating an offer on their own task (`helperUid == requesterUid`). Expected: `PERMISSION_DENIED`.
7. **Shadow Field Injection**: Updating `/tasks/{taskId}` with an undeclared ghost key `isFeatured: true`. Expected: `PERMISSION_DENIED`.
8. **Terminal State Bypass**: Non-admin updating `/tasks/{taskId}` when `status == "closed"`. Expected: `PERMISSION_DENIED`.
9. **Timestamp Forgery**: Creating a task or message with a client-supplied past timestamp instead of `request.time`. Expected: `PERMISSION_DENIED`.
10. **ID Poisoning**: Creating `/tasks/{2000-char-junk-id}` exceeding 128 characters. Expected: `PERMISSION_DENIED`.
11. **Unauthorized Review**: Submitting a review on an `open` task or by a third party not involved in the task. Expected: `PERMISSION_DENIED`.
12. **Query Scraping Private Notifications**: Listing `/notifications` without scoping to `recipientUid == request.auth.uid`. Expected: `PERMISSION_DENIED`.
