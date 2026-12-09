// Security rules verification spec for Kikolo Online Dirty Dozen adversarial cases.
// Executed against Firestore emulator when available.
export const dirtyDozenCases = [
  { id: 1, name: 'Shadow field injection on product create', path: 'products/p1', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Identity spoofing on product create', path: 'products/p2', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified email write', path: 'products/p3', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Document ID poisoning', path: 'products/bad$id..slash', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Client timestamp forgery', path: 'orders/o1', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Cross-user PII private read', path: 'users/other/private/info', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Blanket order list scraping', path: 'orders', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Orphan order item write', path: 'orders/missing/items/i1', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Terminal order state bypass', path: 'orders/delivered1', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Immutable sellerId mutation', path: 'products/p1', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Negative price value poisoning', path: 'products/p1', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Unverified admin email spoof', path: 'orders/o2', expected: 'PERMISSION_DENIED' }
];
