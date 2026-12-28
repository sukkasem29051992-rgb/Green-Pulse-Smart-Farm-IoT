# GreenPulse Smart Farm IoT — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: Any unmatched path is denied (`read, write: if false`).
2. **Verified Identity**: Standard user writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Bootstrapped Admin**: `sukkasem.29051992@gmail.com` is admin ONLY when `request.auth.token.email_verified == true`, or when `/admins/{request.auth.uid}` exists. Non-admins cannot read/write `/admins/{uid}`.
4. **PII Isolation**: `/users/{uid}` contains `email` and is readable ONLY by `request.auth.uid == uid` or verified admin. Non-admins cannot self-assign `role: "admin"` or elevate `maxDevices`.
5. **Device Ownership**: `/devices/{deviceId}` documents require `ownerUid == request.auth.uid` (or admin). `ownerUid` and `createdAt` are immutable after create.
6. **Master Gate on Readings**: `/devices/{deviceId}/readings/{readingId}` requires parent device ownership; readings are immutable (`update: if false`).
7. **Non-Enumerable ESP32 Bridge**: `/deviceSync/{token}` strictly denies `list` (`allow list: if false`). Token must match `^[A-Z0-9\-]{16,64}$` and match `request.resource.data.token`.
8. **Hardware Least Privilege**: Unauthenticated ESP32 callers holding the exact secret `token` can ONLY update `['latest', 'rssi', 'online', 'lastSeen', 'updatedAt']` on `/deviceSync/{token}` (with `online == true` and strict sensor range validation) and `create` immutable readings under `/deviceSync/{token}/readings/{readingId}`. They CANNOT modify `relays`, `name`, `ownerUid`, `deviceId`, or read other devices.
9. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps must strictly equal `request.time`.
10. **Bounded Arrays & Strict Keys**: `relays` list must be exact size `8` and all `create`/`update` requests enforce strict key allowlists (`hasAll`/`hasOnly` on create, `affectedKeys().hasOnly()` on update).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Admin Email Spoof**: Caller claims `email: "sukkasem.29051992@gmail.com"` with `email_verified: false` reading `/users/otherUid` -> `PERMISSION_DENIED`.
2. **Self-Admin Promotion (Create)**: Standard user creates `/users/{uid}` with `role: "admin"` -> `PERMISSION_DENIED`.
3. **Self-Admin Promotion (Update)**: Standard user updates `/users/{uid}` changing `role` or `maxDevices` -> `PERMISSION_DENIED`.
4. **Shadow/Ghost Field Injection**: Authenticated owner adds `isVerified: true` to `/devices/{deviceId}` -> `PERMISSION_DENIED`.
5. **Cross-User PII Read**: Authenticated user A reads `/users/userB` -> `PERMISSION_DENIED`.
6. **Blanket Device List Scraping**: Authenticated user A runs unfiltered `list` on `/devices` -> `PERMISSION_DENIED`.
7. **Owner Hijack**: Authenticated user A creates `/devices/dev1` with `ownerUid: "userB"` or mutates `ownerUid` on update -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Creating `/devices/{1500_char_id}` or `/devices/bad$id` -> `PERMISSION_DENIED`.
9. **ESP32 Token Enumeration**: Calling `list` on `/deviceSync` -> `PERMISSION_DENIED`.
10. **ESP32 Relay Tampering**: Unauthenticated token holder PATCHes `/deviceSync/{token}` attempting to modify `relays` or `ownerUid` -> `PERMISSION_DENIED`.
11. **Sensor Value Poisoning**: Unauthenticated token holder pushes `temp: 9999`, `hum: -50`, or `relay: "HACK"` to `/deviceSync/{token}/readings/{id}` -> `PERMISSION_DENIED`.
12. **Timestamp Forgery**: Creating a reading or device with client-supplied `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
