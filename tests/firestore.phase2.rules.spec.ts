import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Isolated Firestore Security Rules test specification for `/firestore.phase2.rules`.
 *
 * Execution requirement:
 *   - Requires Java JRE (for Firebase Firestore Emulator) and `@firebase/rules-unit-testing`.
 *   - Run against the local emulator only (NEVER against production `formidable-signal-mr7h4`):
 *       firebase emulators:exec --only firestore "npx tsx --test tests/firestore.phase2.rules.spec.ts"
 */

const PROJECT_ID = 'global-e-marketplace-phase2-rules-test';
const RULES_PATH = path.resolve(process.cwd(), 'firestore.phase2.rules');

interface RulesUnitTestingModule {
  initializeTestEnvironment: (config: {
    projectId: string;
    firestore: { rules: string; host?: string; port?: number };
  }) => Promise<TestEnvironmentLike>;
  assertFails: (promise: Promise<unknown>) => Promise<unknown>;
  assertSucceeds: <T>(promise: Promise<T>) => Promise<T>;
}

interface TestEnvironmentLike {
  authenticatedContext: (
    userId: string,
    tokenOptions?: { email?: string; email_verified?: boolean }
  ) => { firestore: () => unknown };
  unauthenticatedContext: () => { firestore: () => unknown };
  withSecurityRulesDisabled: (
    callback: (context: { firestore: () => unknown }) => Promise<void>
  ) => Promise<void>;
  clearFirestore: () => Promise<void>;
  cleanup: () => Promise<void>;
}

async function loadRulesTestingRuntime(): Promise<RulesUnitTestingModule | null> {
  const pkg = ['@firebase', 'rules-unit-testing'].join('/');
  try {
    return (await import(pkg)) as RulesUnitTestingModule;
  } catch {
    return null;
  }
}

function getFirestoreModularHelpers() {
  return import('firebase/firestore');
}

test('firestore.phase2.rules exists and preserves mandatory safety net and collections', () => {
  const rulesText = fs.readFileSync(RULES_PATH, 'utf8');
  assert.ok(rulesText.includes("allow read, write: if false;"), 'Global deny must exist');
  assert.ok(rulesText.includes('isValidMediaCreateClassification'), 'Media classification helper required');
  assert.ok(rulesText.includes('isValidCounterpartyNotification'), 'Counterparty notification helper required');
  assert.ok(rulesText.includes("existing().status != 'closed'"), 'Closed enquiry lock required');
});

test('Isolated Firestore Emulator suite for firestore.phase2.rules', async (t) => {
  const runtime = await loadRulesTestingRuntime();
  const hasEmulatorEnv = Boolean(process.env.FIRESTORE_EMULATOR_HOST);

  if (!runtime || !hasEmulatorEnv) {
    t.skip(
      'Firestore Emulator or @firebase/rules-unit-testing not available in this container (Java JRE missing); live emulator tests marked NOT TESTED.'
    );
    return;
  }

  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  const [host, portStr] = String(process.env.FIRESTORE_EMULATOR_HOST).split(':');
  const testEnv = await runtime.initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: host || '127.0.0.1',
      port: Number(portStr || 8080),
    },
  });

  const { doc, getDoc, setDoc, updateDoc, serverTimestamp } = await getFirestoreModularHelpers();

  try {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore() as Parameters<typeof doc>[0];
      await setDoc(doc(db, 'admins', 'staff-uid'), {
        uid: 'staff-uid',
        role: 'manager',
        permissions: ['moderate_listings', 'manage_users'],
        grantedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'users', 'buyer-uid'), {
        uid: 'buyer-uid',
        displayName: 'Buyer One',
        companyName: 'Buyer Works',
        role: 'buyer',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'users', 'seller-uid'), {
        uid: 'seller-uid',
        displayName: 'Seller One',
        companyName: 'Seller Works',
        role: 'seller',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'media', 'kyc-doc-1'), {
        id: 'kyc-doc-1',
        ownerUid: 'seller-uid',
        name: 'gst.pdf',
        mimeType: 'application/pdf',
        dataUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
        visibility: 'private',
        purpose: 'kyc_private',
        createdAt: '2026-12-16T08:00:00.000Z',
      });
      await setDoc(doc(db, 'media', 'legacy-doc-no-vis'), {
        id: 'legacy-doc-no-vis',
        ownerUid: 'seller-uid',
        name: 'legacy.pdf',
        mimeType: 'application/pdf',
        dataUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
        createdAt: '2026-12-16T08:00:00.000Z',
      });
      await setDoc(doc(db, 'media', 'public-img-1'), {
        id: 'public-img-1',
        ownerUid: 'seller-uid',
        name: 'lathe.jpg',
        mimeType: 'image/jpeg',
        dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==',
        visibility: 'public',
        purpose: 'listing_public',
        createdAt: '2026-12-16T08:00:00.000Z',
      });
      await setDoc(doc(db, 'productInquiries', 'inq-open-1'), {
        id: 'inq-open-1',
        listingId: 'lst-1',
        buyerId: 'buyer-uid',
        sellerId: 'seller-uid',
        message: 'Interested in 2 units',
        status: 'replied',
        followUps: [
          {
            id: 'fu-1',
            actorId: 'seller-uid',
            actorName: 'Seller Works',
            actorRole: 'seller',
            note: 'Available in stock',
            createdAt: '2026-12-16T08:30:00.000Z',
          },
        ],
        createdAt: '2026-12-16T08:00:00.000Z',
      });
      await setDoc(doc(db, 'productInquiries', 'inq-closed-1'), {
        id: 'inq-closed-1',
        listingId: 'lst-1',
        buyerId: 'buyer-uid',
        sellerId: 'seller-uid',
        message: 'Old enquiry',
        status: 'closed',
        createdAt: '2026-12-16T07:00:00.000Z',
      });
    });

    const guestDb = testEnv.unauthenticatedContext().firestore() as Parameters<typeof doc>[0];
    const buyerDb = testEnv.authenticatedContext('buyer-uid').firestore() as Parameters<typeof doc>[0];
    const sellerDb = testEnv.authenticatedContext('seller-uid').firestore() as Parameters<typeof doc>[0];
    const unrelatedDb = testEnv.authenticatedContext('stranger-uid').firestore() as Parameters<typeof doc>[0];
    const staffDb = testEnv.authenticatedContext('staff-uid').firestore() as Parameters<typeof doc>[0];

    // 1. Media privacy enforcement
    await runtime.assertFails(getDoc(doc(guestDb, 'media', 'kyc-doc-1')));
    await runtime.assertFails(getDoc(doc(unrelatedDb, 'media', 'kyc-doc-1')));
    await runtime.assertFails(getDoc(doc(unrelatedDb, 'media', 'legacy-doc-no-vis')));
    await runtime.assertSucceeds(getDoc(doc(sellerDb, 'media', 'kyc-doc-1')));
    await runtime.assertSucceeds(getDoc(doc(staffDb, 'media', 'kyc-doc-1')));
    await runtime.assertSucceeds(getDoc(doc(guestDb, 'media', 'public-img-1')));

    await runtime.assertFails(
      setDoc(doc(sellerDb, 'media', 'bad-kyc-pub'), {
        id: 'bad-kyc-pub',
        ownerUid: 'seller-uid',
        name: 'pan.jpg',
        mimeType: 'image/jpeg',
        dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==',
        visibility: 'public',
        purpose: 'kyc_private',
        createdAt: '2026-12-16T09:00:00.000Z',
      })
    );

    // 2. Notification integrity
    await runtime.assertFails(
      setDoc(doc(unrelatedDb, 'notifications', 'spam-1'), {
        id: 'spam-1',
        userId: 'buyer-uid',
        senderUid: 'stranger-uid',
        eventType: 'product_inquiry',
        relatedCollection: 'productInquiries',
        relatedId: 'inq-open-1',
        title: 'Spoofed alert',
        message: 'Unsolicited message',
        timestamp: '2026-12-16T09:00:00.000Z',
        read: false,
        type: 'inquiry',
      })
    );

    await runtime.assertFails(
      setDoc(doc(buyerDb, 'notifications', 'bad-bc-1'), {
        id: 'bad-bc-1',
        title: 'Fake Announcement',
        message: 'Unauthorized broadcast',
        timestamp: '2026-12-16T09:00:00.000Z',
        read: false,
        type: 'system',
        isPublicBroadcast: true,
      })
    );

    await runtime.assertSucceeds(
      setDoc(doc(buyerDb, 'notifications', 'valid-fu-1'), {
        id: 'valid-fu-1',
        userId: 'seller-uid',
        senderUid: 'buyer-uid',
        eventType: 'inquiry_followup',
        relatedCollection: 'productInquiries',
        relatedId: 'inq-open-1',
        title: 'Buyer Follow-Up',
        message: 'Shared delivery window.',
        timestamp: '2026-12-16T09:00:00.000Z',
        read: false,
        type: 'inquiry',
      })
    );

    // 3. Buyer follow-up append-only enforcement on productInquiries
    await runtime.assertSucceeds(
      updateDoc(doc(buyerDb, 'productInquiries', 'inq-open-1'), {
        followUps: [
          {
            id: 'fu-1',
            actorId: 'seller-uid',
            actorName: 'Seller Works',
            actorRole: 'seller',
            note: 'Available in stock',
            createdAt: '2026-12-16T08:30:00.000Z',
          },
          {
            id: 'fu-2',
            actorId: 'buyer-uid',
            actorName: 'Buyer One',
            actorRole: 'buyer',
            note: 'Please dispatch PI',
            createdAt: '2026-12-16T09:01:00.000Z',
          },
        ],
        updatedAt: '2026-12-16T09:01:00.000Z',
      })
    );

    // Closed inquiry follow-up rejected
    await runtime.assertFails(
      updateDoc(doc(buyerDb, 'productInquiries', 'inq-closed-1'), {
        followUps: [
          {
            id: 'fu-c1',
            actorId: 'buyer-uid',
            actorName: 'Buyer One',
            actorRole: 'buyer',
            note: 'Try reopening',
            createdAt: '2026-12-16T09:02:00.000Z',
          },
        ],
        updatedAt: '2026-12-16T09:02:00.000Z',
      })
    );

    // Status tampering by buyer rejected
    await runtime.assertFails(
      updateDoc(doc(buyerDb, 'productInquiries', 'inq-open-1'), {
        status: 'closed',
        updatedAt: '2026-12-16T09:03:00.000Z',
      })
    );
  } finally {
    await testEnv.cleanup();
  }
});
