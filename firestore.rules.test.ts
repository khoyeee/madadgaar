/**
 * Madadgaaar Dirty Dozen Security Invariants Specification Tests
 * Validates expected rule enforcement logic against security_spec.md payloads.
 */
export interface RuleTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payloadSummary: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: RuleTestCase[] = [
  {
    id: 1,
    name: 'Privilege Escalation via user profile create',
    collectionPath: '/users/attacker_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { uid: 'attacker_1', role: 'admin', verificationLevel: 'unverified' },
  },
  {
    id: 2,
    name: 'Self-Verification Spoof on user profile update',
    collectionPath: '/users/attacker_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { verificationLevel: 'cnic_verified' },
  },
  {
    id: 3,
    name: 'PII Snooping on private user info',
    collectionPath: '/users/victim_1/private/info',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { callerUid: 'attacker_1' },
  },
  {
    id: 4,
    name: 'Family Address Leak on task private details',
    collectionPath: '/tasks/task_1/private/details',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { callerUid: 'unselected_user' },
  },
  {
    id: 5,
    name: 'Identity Spoofing on task creation',
    collectionPath: '/tasks/task_spoof',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { id: 'task_spoof', requesterUid: 'victim_1' },
  },
  {
    id: 6,
    name: 'Self-Bidding by task requester',
    collectionPath: '/tasks/task_1/offers/offer_self',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { helperUid: 'requester_1', amountPkr: 500 },
  },
  {
    id: 7,
    name: 'Shadow Field Injection on task update',
    collectionPath: '/tasks/task_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { isFeatured: true },
  },
  {
    id: 8,
    name: 'Terminal State Bypass on closed task',
    collectionPath: '/tasks/task_closed',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { status: 'open' },
  },
  {
    id: 9,
    name: 'Timestamp Forgery with non-server createdAt',
    collectionPath: '/tasks/task_time',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 10,
    name: 'ID Poisoning exceeding 128 chars',
    collectionPath: `/tasks/${'a'.repeat(200)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { id: 'a'.repeat(200) },
  },
  {
    id: 11,
    name: 'Unauthorized Review on uncompleted task',
    collectionPath: '/reviews/rev_bad',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { taskId: 'task_open', overallRating: 5 },
  },
  {
    id: 12,
    name: 'Query Scraping private notifications',
    collectionPath: '/notifications',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { filter: 'none' },
  },
];
