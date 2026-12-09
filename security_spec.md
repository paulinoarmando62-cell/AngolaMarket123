# Kikolo Online Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity Integrity**: Every user profile (`/users/{userId}`), private PII doc (`/users/{userId}/private/{docId}`), product (`/products/{productId}`), order (`/orders/{orderId}`), and affiliate link (`/affiliateLinks/{linkId}`) must bind its ownership field (`uid`, `sellerId`, `buyerId`, `affiliateUid`) to `request.auth.uid` on creation and keep it immutable on updates.
2. **PII Isolation**: Phone numbers, email addresses, IBANs, and delivery addresses are isolated to `/users/{userId}/private/{docId}` and `/orders/{orderId}`, readable only by the owner (`request.auth.uid`) or verified admin.
3. **Master Gate on Subcollections**: `/orders/{orderId}/items/{itemId}` strictly validates that the parent `/orders/{orderId}` exists and belongs to `request.auth.uid` (or admin), and that `buyerId` matches the parent order's `buyerId`.
4. **Server Timestamps & Terminal Locks**: `createdAt` and `updatedAt` must equal `request.time`. Orders in terminal states (`delivered` or `cancelled`) are locked against non-admin updates.
5. **Verified Auth & Bounded Payloads**: All writes require `request.auth != null && request.auth.token.email_verified == true`. All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and all strings/numbers enforce strict type and range bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Product Create**: `{ title: "Phone", ..., isAdminVerified: true }` -> `PERMISSION_DENIED` (blocked by `keys().hasOnly(...)`).
2. **Identity Spoofing on Product Create**: `{ title: "Phone", sellerId: "victim_uid", ... }` -> `PERMISSION_DENIED` (`incoming().sellerId == request.auth.uid`).
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempting `create` on `/products/{id}` -> `PERMISSION_DENIED`.
4. **ID Poisoning**: Creating `/products/bad$id..with..slashes` or a 1.5KB doc ID -> `PERMISSION_DENIED` (`isValidId`).
5. **Client Timestamp Forgery**: Creating `/orders/{id}` with `createdAt: "2020-01-01"` instead of `request.time` -> `PERMISSION_DENIED`.
6. **PII Leak (Get Other User's Private Doc)**: `get /users/otherUser/private/info` -> `PERMISSION_DENIED`.
7. **Blanket Order List Scraping**: `list /orders` without `where('buyerId', '==', uid)` -> `PERMISSION_DENIED` (`resource.data.buyerId == request.auth.uid`).
8. **Orphan Order Item**: Creating `/orders/nonexistent_order/items/item1` -> `PERMISSION_DENIED` (`exists()` / `get()` Master Gate).
9. **Terminal State Bypass**: Non-admin updating `/orders/{id}` from `status: 'delivered'` back to `'pending'` -> `PERMISSION_DENIED`.
10. **Immutable Owner Mutation**: Seller updating `sellerId` or `createdAt` on `/products/{id}` -> `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: Updating `/products/{id}` with `priceAoa: -500` or 2KB `title` -> `PERMISSION_DENIED` (`isValidProduct` runs on update).
12. **Admin Email Spoof**: User with `email: "paulinoarmando62@gmail.com"` and `email_verified: false` reading `/orders/{otherOrder}` -> `PERMISSION_DENIED`.
