# SheeGlam Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: Customer PII (`customerName`, `customerPhone`, `customerEmail`, `notes`, `referenceImageUrl`, plus internal `adminNotes`) lives strictly inside `/bookings/{bookingId}` and is readable only by verified Salon Admins (`isAdmin()`). Public visitors can never read `/bookings`.
2. **Duration-Aware Double-Booking Prevention & Atomicity**: Public slot availability checks read `/availabilitySlots/{slotId}`, which contains zero PII. For every booking (whether choosing a specific stylist or "No Preference"), a Firestore transaction reserves all overlapping 30-minute slot buckets (`slotIds`) atomically alongside `/bookings/{bookingId}` (`existsAfter` / `getAfter` invariants) and rejects the transaction if any slot already exists.
3. **Initial Booking State**: Public booking submissions must initialize `status` to `'Pending'` and timestamps (`createdAt`, `updatedAt`) to `request.time`. Public visitors cannot self-confirm (`Confirmed` or `Completed`), inject `adminNotes` or Calendar sync metadata, or update/delete bookings.
4. **Admin RBAC**: Only verified Google Sign-In accounts matching the bootstrapped salon owner email (`ashlywochwada@gmail.com`) or listed in `/admins/{uid}` with `email_verified == true` can manage bookings, services, staff, gallery, salon settings, or admin membership.
5. **Path & Size Bounds**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string and array field has strict upper length bounds matching `firebase-blueprint.json`.
6. **Two-Factor Booking Status Tracking**: `/bookingTrackers/{trackerId}` is keyed strictly by the 64-character lowercase SHA-256 hex digest of `normalizedReferenceCode:normalizedPhone`. `allow list: if false;` blocks all collection queries and enumeration, `allow get` requires knowing both the booking reference and phone number, and no phone number, email, or private notes are stored in tracker documents.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Booking List Scrape**: Anonymous user runs `getDocs(collection(db, 'bookings'))` -> Denied (requires `isAdmin()`).
2. **Unauthenticated Booking Get**: Anonymous user runs `getDoc(doc(db, 'bookings', 'booking-1'))` -> Denied.
3. **Self-Confirmed Booking**: Public customer submits a booking with `status: 'Confirmed'` or injects `confirmedAt` / `cancelledAt` -> Denied (`incoming().status == 'Pending'` and forbidden fields enforced).
4. **Shadow Field Injection on Booking**: Public customer adds `isVerified: true` or `discountOverride: 100` to `/bookings/{id}` -> Denied (`keys().hasOnly(...)` enforced).
5. **Fake Client Timestamp**: Public customer sets `createdAt` to a backdated timestamp instead of `serverTimestamp()` -> Denied (`createdAt == request.time`).
6. **Orphan Slot Lock Poisoning**: Attacker creates `/availabilitySlots/2026-12-20_1000_stylist-1` without an atomic matching `/bookings/{bookingId}` -> Denied (`existsAfter` + `getAfter` check).
7. **Duplicate Slot Double-Booking**: Two customers attempt to book `staff-1` at `2026-12-20 10:00` -> Second write denied (`!exists(/databases/.../availabilitySlots/...)`).
8. **ID Poisoning**: Client writes to `/bookings/${'a'.repeat(200)}` or `/bookings/bad$id` -> Denied (`isValidId()`).
9. **Unverified Admin Email Spoof**: Signed-in user with `email_verified: false` tries to read `/bookings` -> Denied (`email_verified == true`).
10. **Self-Promotion to Admin**: Non-admin authenticated user tries to write `/admins/{theirUid}` -> Denied (`isAdmin()` required).
11. **Public Catalog Mutation**: Non-admin user tries to edit `/services/hair` prices or delete `/gallery/item-1` -> Denied (`isAdmin()`).
12. **Customer PII Leak in Slot Lock or Tracker**: Attacker tries to inject `customerPhone` into `/availabilitySlots/{slotId}` or `/bookingTrackers/{trackerId}`, or runs `getDocs(collection(db, 'bookingTrackers'))` -> Denied (`keys().hasOnly(...)` and `allow list: if false;` enforced).
