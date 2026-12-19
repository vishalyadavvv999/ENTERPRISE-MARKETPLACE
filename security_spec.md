# Firestore Security Specification — GLOBAL E-MARKETPLACE

## Phase 0: Data Invariants
1. **Master Source of Truth & Ownership**: Every user-scoped resource (`/users/{userId}`, `/users/{userId}/private/{docId}`, `/users/{userId}/wishlist/{listingId}`, `/users/{userId}/savedSearches/{searchId}`) is rooted at `{userId}` matching `request.auth.uid` for authenticated users. Admin/staff elevation strictly requires an authorized UID-keyed grant document in `/admins/{request.auth.uid}` (Super Admin requires `role == 'admin'`). No automatic email-based privilege escalation is permitted.
2. **PII Isolation**: Sensitive fields (`email`, `phone`, `gstin`, `pan`, `bankAccount`) are isolated inside `/users/{userId}/private/{docId}` (`contact`) and readable/writable strictly by `isOwner(userId)` or `isStaff()`. Non-PII public supplier directory cards live separately in `/publicSellers/{sellerId}`.
3. **Privilege Escalation Prevention**: Users creating `/users/{userId}` can only self-register as `'buyer'`, `'seller'`, or `'both'` with `status: 'pending'` and `verificationStatus: 'unverified'`. Self-assigning `'admin'` or any staff role without an existing Super Admin grant in `/admins/{uid}` is strictly denied.
4. **Immutable Ownership & Temporal Integrity**: `uid`, `sellerId`, `buyerId`, `buyerUid`, `ownerUid`, `userId`, `actorId`, and `createdAt` are immutable after creation; server timestamps (`request.time`) are enforced on user profile/private/wishlist/savedSearch/inquiry writes.
5. **Listing & Enquiry Workflow Integrity**: Seller-created `/listings/{listingId}` records start with `moderationStatus: 'pending'` (unless created by staff) and `isDeleted: false`; sellers cannot self-approve (`moderationStatus == 'approved'`), feature, or sponsor their own listings without staff/admin privileges. Buyer `/inquiries/{inquiryId}` and `/businessInquiries/{inquiryId}` start with `status: 'new'`; resolved records are locked against non-staff modification.
6. **Path Variable Hardening & Size Bounds**: Every document ID (`userId`, `docId`, `listingId`, `searchId`, `inquiryId`, `mediaId`, etc.) must pass `isValidId(id)` (`1..128` chars matching `^[a-zA-Z0-9_\\-]+$`) on document-level operations (`get`, `create`, `update`, `delete`), while `allow list` rules remain cleanly separated without unbound path-ID checks. Media documents enforce `dataUrl.size() <= 750000`.
7. **Admin Privilege Separation & Settings Validation**: Modifying `role` or `permissions` on `/users/{userId}` or `/admins/{userId}` requires Super Admin (`isAdmin()`). Writes to `/siteConfig/{docId}` (`main`, `settings`, `contactInfo`, `paymentConfig`, `_seedMeta`) and `/notifications/{notifId}` enforce strict allowlisted schemas and field bounds.

## The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Creating/modifying `/users/u1`, `/listings/l1`, `/siteConfig/main`, or `/admins/u1` without `request.auth`.
2. **Admin Email Escalation Attempt (Unverified or Verified)**: Signed in with the primary admin email (whether `email_verified == false` or `email_verified == true`) whose Firebase UID has no `/admins/{uid}` record attempting to read `/admins/u1`, self-create `/admins/{uid}`, or write `/siteConfig/main`.
3. **Cross-Tenant User Spoof**: User A (`uid: 'uA'`) writing `/users/uB` or creating `/listings/l1` with `sellerId: 'uB'`.
4. **Self-Assigned Staff/Admin Escalation**: User A creating `/users/uA` with `role: 'admin'` or `role: 'manager'`.
5. **Role or KYC Escalation Update**: User A updating `/users/uA` to change `role`, `status: 'verified'`, `verificationStatus: 'approved'`, or `permissions`.
6. **Seller Self-Moderation Bypass**: Seller updating `/listings/l1` to force `moderationStatus: 'approved'` or `featured: true`.
7. **PII Blanket Read**: Non-staff User A reading `/users/uB/private/contact`, `/users`, `/businessInquiries`, or `/activityLogs` of another user.
8. **ID Poisoning Attack**: Writing to `/users/uA/wishlist/..%2Fbad` or a >128-char ID.
9. **Client Timestamp Tampering**: Creating `/users/uA/wishlist/lst1` or `/inquiries/inq1` with forged timestamp instead of `request.time`.
10. **Orphaned Subcollection Write**: Writing `/users/uA/wishlist/lst1` before `/users/uA` exists.
11. **Terminal State Bypass**: Buyer modifying `/inquiries/inq1` after staff marked `status: 'resolved'`.
12. **Admin Marker Tampering**: Non-admin attempting to create/update/delete `/admins/uA`.
