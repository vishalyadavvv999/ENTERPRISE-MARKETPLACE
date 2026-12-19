/**
 * Phase 8 Isolated Firestore Emulator Suite — Full 4-Role Workflows, Persistence & RBAC
 *
 * Exercises:
 *   1. Candidate `firestore.phase2.rules` (all 12 adversarial "Dirty Dozen" payloads,
 *      Buyer / Seller / Buyer + Seller / Super Admin / Manager / Stranger / Unauthenticated
 *      RBAC, media privacy, product lifecycle incl. Price on Request & 29th category,
 *      enquiry + follow-up + close lock, quotation lifecycle, counterparty notifications,
 *      wishlist / savedSearches, KYC approval, extended 5 branding keys, and persistence).
 *   2. Baseline `firestore.rules` (read-only compatibility verification confirming exact
 *      pre-deploy dependencies: media visibility/purpose, productInquiries.updatedAt,
 *      extended siteConfig keys, and anonymous media.get vulnerability).
 *
 * Never touches live Firebase project `formidable-signal-mr7h4`.
 * Skips gracefully when FIRESTORE_EMULATOR_HOST or `@firebase/rules-unit-testing` is absent.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

import {
  DEFAULT_BRAND_TAGLINES,
  DEFAULT_MISSION_POINTS,
  DEFAULT_MISSION_TITLE,
  DEFAULT_VISION_STATEMENT,
  DEFAULT_VISION_TITLE,
} from '../src/utils/brandingUtils.ts';
import { MISCELLANEOUS_CATEGORY } from '../src/data/categories.ts';
import {
  buildInquiryReplyNotification,
  buildProductInquiryNotification,
  buildQuotationEventNotification,
} from '../src/utils/notificationUtils.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const LIVE_RULES = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
const PHASE2_RULES = fs.readFileSync(path.join(ROOT, 'firestore.phase2.rules'), 'utf8');
const NOW = '2026-12-17T18:00:00.000Z';
const TINY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadRulesUnitTesting(): Promise<any | null> {
  try {
    const pkg = ['@firebase', 'rules-unit-testing'].join('/');
    return await import(pkg);
  } catch {
    return null;
  }
}

function getEmulatorHostPort(): { host: string; port: number } | null {
  const raw = process.env.FIRESTORE_EMULATOR_HOST;
  if (!raw) return null;
  const [host, portStr] = raw.split(':');
  return { host: host || '127.0.0.1', port: Number(portStr) || 8080 };
}

function baseListing(overrides: Record<string, unknown> = {}) {
  return {
    id: 'lst-emu-1',
    listingCode: 'GEM-100001',
    title: 'Industrial CNC Turning Center 250mm',
    categoryId: MISCELLANEOUS_CATEGORY.id,
    categorySlug: MISCELLANEOUS_CATEGORY.slug,
    categoryName: MISCELLANEOUS_CATEGORY.name,
    listingType: 'machinery',
    condition: 'Used',
    price: 450000,
    priceUnit: 'per Unit',
    negotiable: true,
    quantity: 2,
    unit: 'Unit',
    city: 'Pune',
    state: 'Maharashtra',
    country: 'India',
    countryOfOrigin: 'India',
    location: 'Pune, Maharashtra',
    currency: 'INR',
    tradeTerms: 'Local',
    description: 'Maintained CNC turning center ready for inspection.',
    specifications: [{ label: 'Swing', value: '250 mm' }],
    images: ['media://med-pub-1'],
    documents: [],
    sellerId: 'seller-u1',
    sellerName: 'Aarav Mehta',
    sellerCompany: 'Mehta Precision Works',
    sellerCity: 'Pune',
    sellerVerified: false,
    featured: false,
    isSponsored: false,
    isHomepagePromoted: false,
    moderationStatus: 'pending',
    status: 'active',
    views: 0,
    inquiriesCount: 0,
    isFreeListing: true,
    isDeleted: false,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function baseLegacySiteConfig() {
  return {
    banners: [],
    featuredListingIds: ['lst-101'],
    featuredCategorySlugs: ['machinery'],
    siteTitle: 'GLOBAL E-MARKETPLACE',
    siteTagline: DEFAULT_BRAND_TAGLINES.hero,
    aboutContent: 'Global B2B industrial marketplace.',
    marketplacePolicy: 'Free launch for initial 2-3 months.',
    logoText: 'GLOBAL E-MARKETPLACE',
    idleTimeoutMinutes: 45,
    financialModulesEnabled: false,
    externalAuctionUrl: 'https://www.globaleauctions.in',
    updatedAt: NOW,
  };
}

test('Phase 8 emulator suite — candidate firestore.phase2.rules (RBAC, workflows & persistence)', async (t) => {
  const emu = getEmulatorHostPort();
  const rut = emu ? await loadRulesUnitTesting() : null;
  if (!emu || !rut) {
    t.skip('FIRESTORE_EMULATOR_HOST or @firebase/rules-unit-testing unavailable.');
    return;
  }

  const { initializeTestEnvironment, assertFails, assertSucceeds } = rut;
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-gea-phase8-candidate',
    firestore: { host: emu.host, port: emu.port, rules: PHASE2_RULES },
  });

  try {
    await testEnv.clearFirestore();

    const anon = testEnv.unauthenticatedContext().firestore();
    const buyer = testEnv.authenticatedContext('buyer-u1', { email: 'buyer@test.local', email_verified: true }).firestore();
    const seller = testEnv.authenticatedContext('seller-u1', { email: 'seller@test.local', email_verified: true }).firestore();
    const both = testEnv.authenticatedContext('both-u1', { email: 'both@test.local', email_verified: true }).firestore();
    const stranger = testEnv.authenticatedContext('stranger-u1', { email: 'stranger@test.local', email_verified: true }).firestore();
    const spoofAdmin = testEnv.authenticatedContext('spoof-u1', { email: 'globaleauction47@gmail.com', email_verified: false }).firestore();
    const verifiedEmailOnly = testEnv.authenticatedContext('email-only-u1', { email: 'globaleauction47@gmail.com', email_verified: true }).firestore();
    const admin = testEnv.authenticatedContext('admin-u1', { email: 'globaleauction47@gmail.com', email_verified: true }).firestore();
    const manager = testEnv.authenticatedContext('mgr-u1', { email: 'mgr@test.local', email_verified: true }).firestore();

    await t.test('1. Default deny & Dirty Dozen adversarial payloads', async () => {
      await assertFails(getDoc(doc(anon, 'unknownCollection', 'x')));
      await assertFails(setDoc(doc(anon, 'users', 'u1'), { uid: 'u1' }));
      await assertFails(setDoc(doc(anon, 'listings', 'l1'), baseListing({ id: 'l1' })));
      await assertFails(setDoc(doc(anon, 'siteConfig', 'main'), baseLegacySiteConfig()));
      await assertFails(setDoc(doc(anon, 'admins', 'u1'), { uid: 'u1', role: 'admin', grantedAt: serverTimestamp() }));

      // Unverified AND verified admin email spoof WITHOUT /admins/{uid} grant (strictly UID-based)
      await assertFails(getDoc(doc(spoofAdmin, 'admins', 'admin-u1')));
      await assertFails(setDoc(doc(spoofAdmin, 'siteConfig', 'main'), baseLegacySiteConfig()));
      await assertFails(setDoc(doc(spoofAdmin, 'admins', 'spoof-u1'), { uid: 'spoof-u1', role: 'admin', grantedAt: serverTimestamp() }));

      await assertFails(getDoc(doc(verifiedEmailOnly, 'admins', 'admin-u1')));
      await assertFails(getDocs(collection(verifiedEmailOnly, 'admins')));
      await assertFails(setDoc(doc(verifiedEmailOnly, 'admins', 'email-only-u1'), { uid: 'email-only-u1', role: 'admin', email: 'globaleauction47@gmail.com', grantedAt: serverTimestamp() }));
      await assertFails(setDoc(doc(verifiedEmailOnly, 'siteConfig', 'main'), baseLegacySiteConfig()));
      await assertFails(setDoc(doc(verifiedEmailOnly, 'users', 'email-only-u1'), {
        uid: 'email-only-u1', displayName: 'Email Only', companyName: 'Test Co', role: 'admin',
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      }));

      // Orphaned wishlist & savedSearch before user doc exists
      await assertFails(setDoc(doc(buyer, 'users', 'buyer-u1', 'wishlist', 'lst-1'), {
        uid: 'buyer-u1', listingId: 'lst-1', title: 'Item', savedAt: serverTimestamp(),
      }));
      await assertFails(setDoc(doc(buyer, 'users', 'buyer-u1', 'savedSearches', 'sq-1'), {
        uid: 'buyer-u1', queryText: 'cnc', createdAt: serverTimestamp(),
      }));

      // Self-assigned admin/manager on create
      await assertFails(setDoc(doc(buyer, 'users', 'buyer-u1'), {
        uid: 'buyer-u1', displayName: 'B', companyName: 'BC', role: 'admin',
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      }));
      await assertFails(setDoc(doc(buyer, 'users', 'buyer-u1'), {
        uid: 'buyer-u1', displayName: 'B', companyName: 'BC', role: 'manager',
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      }));

      // Forged client timestamp on user create
      await assertFails(setDoc(doc(buyer, 'users', 'buyer-u1'), {
        uid: 'buyer-u1', displayName: 'B', companyName: 'BC', role: 'buyer',
        createdAt: new Date('2020-01-01T00:00:00Z'), updatedAt: new Date('2020-01-01T00:00:00Z'),
      }));

      // Cross-tenant spoof & admin marker tampering
      await assertFails(setDoc(doc(buyer, 'users', 'seller-u1'), {
        uid: 'seller-u1', displayName: 'Fake', companyName: 'FakeCo', role: 'seller',
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      }));
      await assertFails(setDoc(doc(buyer, 'admins', 'buyer-u1'), {
        uid: 'buyer-u1', role: 'admin', grantedAt: serverTimestamp(),
      }));

      // ID poisoning (>128 chars)
      const longId = 'a'.repeat(129);
      await assertFails(setDoc(doc(buyer, 'users', longId), { uid: longId }));
    });

    await t.test('2. Four-role onboarding, PII isolation, and staff privilege separation', async () => {
      for (const [ctx, uid, role, email] of [
        [buyer, 'buyer-u1', 'buyer', 'buyer@test.local'],
        [seller, 'seller-u1', 'seller', 'seller@test.local'],
        [both, 'both-u1', 'both', 'both@test.local'],
        [stranger, 'stranger-u1', 'buyer', 'stranger@test.local'],
      ] as const) {
        await assertSucceeds(setDoc(doc(ctx, 'users', uid), {
          uid, displayName: `User ${role}`, companyName: `${role} Industries`,
          role, status: 'pending', verificationStatus: 'unverified',
          emdBalance: 0, featuredProfile: false,
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        }));
        await assertSucceeds(setDoc(doc(ctx, 'users', uid, 'private', 'contact'), {
          uid, email, phone: '9876543210', gstin: '27ABCDE1234F1Z5',
          updatedAt: serverTimestamp(),
        }));
      }

      // Provision Super Admin UID record out-of-band (mirrors Firebase Console provisioning)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await testEnv.withSecurityRulesDisabled(async (ctx: any) => {
        const db = ctx.firestore() as typeof anon;
        await setDoc(doc(db, 'admins', 'admin-u1'), {
          uid: 'admin-u1', role: 'admin', email: 'globaleauction47@gmail.com', grantedAt: serverTimestamp(),
        });
      });

      // Authorized Super Admin UID creates own profile + grants Manager staff role
      await assertSucceeds(setDoc(doc(admin, 'users', 'admin-u1'), {
        uid: 'admin-u1', displayName: 'Super Admin', companyName: 'GLOBAL E-AUCTION',
        role: 'admin', status: 'verified', verificationStatus: 'approved',
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      }));
      await assertSucceeds(setDoc(doc(admin, 'admins', 'mgr-u1'), {
        uid: 'mgr-u1', role: 'manager', email: 'mgr@test.local',
        permissions: ['moderate_listings', 'manage_enquiries'], grantedAt: serverTimestamp(),
      }));

      // PII isolation: stranger and verified-email-only user cannot read seller's profile or private contact
      await assertFails(getDoc(doc(stranger, 'users', 'seller-u1')));
      await assertFails(getDoc(doc(stranger, 'users', 'seller-u1', 'private', 'contact')));
      await assertFails(getDoc(doc(verifiedEmailOnly, 'users', 'seller-u1', 'private', 'contact')));
      await assertFails(getDocs(collection(stranger, 'users')));
      await assertSucceeds(getDoc(doc(admin, 'users', 'seller-u1', 'private', 'contact')));

      // Self-escalation blocked
      await assertFails(updateDoc(doc(buyer, 'users', 'buyer-u1'), { role: 'admin', updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(buyer, 'users', 'buyer-u1'), { status: 'verified', updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(buyer, 'users', 'buyer-u1'), { verificationStatus: 'approved', updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(buyer, 'users', 'buyer-u1'), { emdBalance: 99999, updatedAt: serverTimestamp() }));

      // Legitimate profile update succeeds
      await assertSucceeds(updateDoc(doc(buyer, 'users', 'buyer-u1'), { city: 'Mumbai', updatedAt: serverTimestamp() }));

      // Manager cannot elevate roles, edit /admins, or delete users
      await assertFails(updateDoc(doc(manager, 'users', 'buyer-u1'), { role: 'admin', updatedAt: serverTimestamp() }));
      await assertFails(setDoc(doc(manager, 'admins', 'buyer-u1'), { uid: 'buyer-u1', role: 'manager', grantedAt: serverTimestamp() }));
      await assertFails(deleteDoc(doc(manager, 'users', 'stranger-u1')));
    });

    await t.test('3. Media privacy & classification', async () => {
      await assertFails(setDoc(doc(seller, 'media', 'med-bad'), {
        id: 'med-bad', ownerUid: 'seller-u1', name: 'pan.png', mimeType: 'image/png',
        dataUrl: TINY_PNG, visibility: 'public', purpose: 'kyc_private', createdAt: NOW,
      }));
      await assertFails(setDoc(doc(seller, 'media', 'med-banner'), {
        id: 'med-banner', ownerUid: 'seller-u1', name: 'b.png', mimeType: 'image/png',
        dataUrl: TINY_PNG, visibility: 'public', purpose: 'banner_public', createdAt: NOW,
      }));
      await assertSucceeds(setDoc(doc(seller, 'media', 'med-kyc-1'), {
        id: 'med-kyc-1', ownerUid: 'seller-u1', name: 'gst.png', mimeType: 'image/png',
        dataUrl: TINY_PNG, visibility: 'private', purpose: 'kyc_private', createdAt: NOW,
      }));
      await assertSucceeds(setDoc(doc(seller, 'media', 'med-pub-1'), {
        id: 'med-pub-1', ownerUid: 'seller-u1', name: 'cnc.png', mimeType: 'image/png',
        dataUrl: TINY_PNG, visibility: 'public', purpose: 'listing_public', createdAt: NOW,
      }));

      await assertFails(getDoc(doc(anon, 'media', 'med-kyc-1')));
      await assertFails(getDoc(doc(stranger, 'media', 'med-kyc-1')));
      await assertSucceeds(getDoc(doc(seller, 'media', 'med-kyc-1')));
      await assertSucceeds(getDoc(doc(admin, 'media', 'med-kyc-1')));
      await assertSucceeds(getDoc(doc(anon, 'media', 'med-pub-1')));
      await assertFails(updateDoc(doc(seller, 'media', 'med-pub-1'), { name: 'changed.png' }));
    });

    await t.test('4. Product submission, approval, publication, Price on Request & persistence', async () => {
      // Cross-tenant & self-approval on create blocked
      await assertFails(setDoc(doc(seller, 'listings', 'lst-spoof'), baseListing({ id: 'lst-spoof', sellerId: 'both-u1' })));
      await assertFails(setDoc(doc(seller, 'listings', 'lst-selfapp'), baseListing({ id: 'lst-selfapp', moderationStatus: 'approved' })));
      await assertFails(setDoc(doc(seller, 'listings', 'lst-feat'), baseListing({ id: 'lst-feat', featured: true })));

      // Standard listing (29th category) + Price on Request export listing + draft
      await assertSucceeds(setDoc(doc(seller, 'listings', 'lst-emu-1'), baseListing()));
      await assertSucceeds(setDoc(doc(seller, 'listings', 'lst-emu-por'), baseListing({
        id: 'lst-emu-por', listingCode: 'GEM-100002', title: 'Export Transformer Unit',
        price: 0, currency: 'USD', tradeTerms: 'FOB', country: 'United Arab Emirates',
      })));
      await assertSucceeds(setDoc(doc(seller, 'listings', 'lst-emu-draft'), baseListing({
        id: 'lst-emu-draft', listingCode: 'GEM-100003', status: 'draft',
      })));

      // Pending listing is hidden from anon & buyer, visible to seller & admin
      await assertFails(getDoc(doc(anon, 'listings', 'lst-emu-1')));
      await assertFails(getDoc(doc(buyer, 'listings', 'lst-emu-1')));
      await assertSucceeds(getDoc(doc(seller, 'listings', 'lst-emu-1')));
      await assertSucceeds(getDoc(doc(admin, 'listings', 'lst-emu-1')));

      // Seller & stranger cannot self-approve or feature
      await assertFails(updateDoc(doc(seller, 'listings', 'lst-emu-1'), { moderationStatus: 'approved' }));
      await assertFails(updateDoc(doc(seller, 'listings', 'lst-emu-1'), { featured: true }));
      await assertFails(updateDoc(doc(stranger, 'listings', 'lst-emu-1'), { title: 'Hacked' }));
      await assertFails(deleteDoc(doc(stranger, 'listings', 'lst-emu-1')));

      // Super Admin approves & publishes lst-emu-1 and lst-emu-por
      await assertSucceeds(updateDoc(doc(admin, 'listings', 'lst-emu-1'), { moderationStatus: 'approved' }));
      await assertSucceeds(updateDoc(doc(manager, 'listings', 'lst-emu-por'), { moderationStatus: 'approved' }));

      // Public/buyer can now read approved listings and query them
      const fresh = await assertSucceeds(getDoc(doc(anon, 'listings', 'lst-emu-1')));
      assert.equal(fresh.data()?.moderationStatus, 'approved');
      assert.equal(fresh.data()?.categorySlug, 'miscellaneous-products');
      const porSnap = await assertSucceeds(getDoc(doc(buyer, 'listings', 'lst-emu-por')));
      assert.equal(porSnap.data()?.price, 0);
      assert.equal(porSnap.data()?.currency, 'USD');

      // Buyer +1 view increment works; +5 or price tamper denied
      await assertSucceeds(updateDoc(doc(buyer, 'listings', 'lst-emu-1'), { views: 1 }));
      await assertFails(updateDoc(doc(buyer, 'listings', 'lst-emu-1'), { views: 6 }));
      await assertFails(updateDoc(doc(buyer, 'listings', 'lst-emu-1'), { views: 2, price: 1 }));

      // Seller can delete own draft
      await assertSucceeds(deleteDoc(doc(seller, 'listings', 'lst-emu-draft')));
    });

    await t.test('5. Product enquiry, reply, append-only buyer follow-up, close lock & notifications', async () => {
      await assertSucceeds(setDoc(doc(buyer, 'productInquiries', 'inq-emu-1'), {
        id: 'inq-emu-1', listingId: 'lst-emu-1', listingTitle: 'Industrial CNC Turning Center 250mm',
        listingCode: 'GEM-100001', buyerId: 'buyer-u1', buyerName: 'User buyer',
        buyerCompany: 'buyer Industries', sellerId: 'seller-u1', sellerCompany: 'Mehta Precision Works',
        quantityRequired: '1 Unit', offerPrice: 420000, message: 'Interested in inspection next week.',
        status: 'new', followUps: [], createdAt: NOW,
      }));
      await assertSucceeds(updateDoc(doc(buyer, 'listings', 'lst-emu-1'), { inquiriesCount: 1 }));

      // Stranger denied reading/updating
      await assertFails(getDoc(doc(stranger, 'productInquiries', 'inq-emu-1')));
      await assertFails(updateDoc(doc(stranger, 'productInquiries', 'inq-emu-1'), { replyMessage: 'Spam' }));

      // Counterparty notification allowed for buyer -> seller, blocked for stranger
      const notifToSeller = buildProductInquiryNotification({
        id: 'notif-inq-1', inquiryId: 'inq-emu-1', sellerId: 'seller-u1', buyerId: 'buyer-u1',
        buyerCompany: 'buyer Industries', listingId: 'lst-emu-1', listingCode: 'GEM-100001',
        listingTitle: 'Industrial CNC Turning Center 250mm', timestamp: NOW,
      });
      await assertSucceeds(setDoc(doc(buyer, 'notifications', 'notif-inq-1'), notifToSeller));
      await assertFails(setDoc(doc(stranger, 'notifications', 'notif-spoof'), {
        ...notifToSeller, id: 'notif-spoof', senderUid: 'stranger-u1',
      }));

      // Seller replies (with updatedAt) & notifies buyer
      await assertSucceeds(updateDoc(doc(seller, 'productInquiries', 'inq-emu-1'), {
        replyMessage: 'Available for inspection Tuesday.', status: 'replied',
        repliedAt: NOW, updatedAt: NOW,
      }));
      await assertSucceeds(setDoc(doc(seller, 'notifications', 'notif-rep-1'), buildInquiryReplyNotification({
        id: 'notif-rep-1', inquiryId: 'inq-emu-1', buyerId: 'buyer-u1', sellerId: 'seller-u1',
        sellerCompany: 'Mehta Precision Works', listingId: 'lst-emu-1', listingCode: 'GEM-100001',
        listingTitle: 'Industrial CNC Turning Center 250mm', timestamp: NOW,
      })));

      // Buyer appends follow-up; tampering status or rewriting history denied
      const f1 = { id: 'f1', actorId: 'buyer-u1', actorName: 'Buyer', actorRole: 'buyer', note: '10 AM works.', createdAt: NOW };
      await assertSucceeds(updateDoc(doc(buyer, 'productInquiries', 'inq-emu-1'), { followUps: [f1], updatedAt: NOW }));
      await assertFails(updateDoc(doc(buyer, 'productInquiries', 'inq-emu-1'), { status: 'closed', updatedAt: NOW }));
      await assertFails(updateDoc(doc(buyer, 'productInquiries', 'inq-emu-1'), {
        followUps: [{ ...f1, note: 'Edited history' }, { ...f1, id: 'f2' }], updatedAt: NOW,
      }));

      // Seller closes enquiry -> further buyer follow-up denied
      await assertSucceeds(updateDoc(doc(seller, 'productInquiries', 'inq-emu-1'), { status: 'closed', updatedAt: NOW }));
      await assertFails(updateDoc(doc(buyer, 'productInquiries', 'inq-emu-1'), {
        followUps: [f1, { ...f1, id: 'f2', note: 'After close' }], updatedAt: NOW,
      }));

      // Legacy /inquiries terminal state bypass (Dirty Dozen #11)
      await assertSucceeds(setDoc(doc(buyer, 'inquiries', 'binq-1'), {
        buyerUid: 'buyer-u1', companyName: 'buyer Industries', interestedMaterial: 'CNC',
        inquiryMessage: 'Need quote urgently', status: 'new',
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      }));
      await assertSucceeds(updateDoc(doc(admin, 'inquiries', 'binq-1'), {
        status: 'resolved', updatedAt: serverTimestamp(),
      }));
      await assertFails(updateDoc(doc(buyer, 'inquiries', 'binq-1'), {
        inquiryMessage: 'Reopening', updatedAt: serverTimestamp(),
      }));
    });

    await t.test('6. Quotation lifecycle, counterparty notifications & persistence', async () => {
      await assertSucceeds(setDoc(doc(buyer, 'quotations', 'qt-emu-1'), {
        id: 'qt-emu-1', quotationCode: 'RFQ-Q-0001', listingId: 'lst-emu-1',
        listingTitle: 'Industrial CNC Turning Center 250mm', buyerId: 'buyer-u1',
        buyerName: 'User buyer', buyerCompany: 'buyer Industries',
        sellerId: 'seller-u1', sellerCompany: 'Mehta Precision Works',
        quantity: '1 Unit', requestedPrice: 430000, status: 'requested',
        createdAt: NOW, updatedAt: NOW,
      }));
      await assertFails(getDoc(doc(stranger, 'quotations', 'qt-emu-1')));

      await assertSucceeds(setDoc(doc(buyer, 'notifications', 'notif-qt-1'), buildQuotationEventNotification({
        id: 'notif-qt-1', quotationId: 'qt-emu-1', quotationCode: 'RFQ-Q-0001',
        listingId: 'lst-emu-1', listingTitle: 'CNC', senderUid: 'buyer-u1',
        recipientUid: 'seller-u1', actorLabel: 'buyer Industries', status: 'requested', timestamp: NOW,
      })));

      await assertSucceeds(updateDoc(doc(seller, 'quotations', 'qt-emu-1'), {
        quotedUnitPrice: 440000, gstPercent: 18, validityDays: 15,
        deliveryTerms: 'Ex-Works Pune', status: 'quoted', updatedAt: NOW,
      }));
      await assertSucceeds(setDoc(doc(seller, 'notifications', 'notif-qt-2'), buildQuotationEventNotification({
        id: 'notif-qt-2', quotationId: 'qt-emu-1', quotationCode: 'RFQ-Q-0001',
        listingId: 'lst-emu-1', listingTitle: 'CNC', senderUid: 'seller-u1',
        recipientUid: 'buyer-u1', actorLabel: 'Mehta Precision Works', status: 'quoted', timestamp: NOW,
      })));

      await assertSucceeds(updateDoc(doc(buyer, 'quotations', 'qt-emu-1'), {
        status: 'accepted', updatedAt: NOW,
      }));
      const qtSnap = await assertSucceeds(getDoc(doc(seller, 'quotations', 'qt-emu-1')));
      assert.equal(qtSnap.data()?.status, 'accepted');
      assert.equal(qtSnap.data()?.quotedUnitPrice, 440000);
    });

    await t.test('7. Buyer + Seller (both) dual-role workflow, wishlist & savedSearches', async () => {
      // Seller side
      await assertSucceeds(setDoc(doc(both, 'listings', 'lst-both-1'), baseListing({
        id: 'lst-both-1', sellerId: 'both-u1', title: 'Dual-Role Copper Busbar Lot',
      })));
      // Buyer side: RFQ, wishlist, savedSearch (create once; update denied)
      await assertSucceeds(setDoc(doc(both, 'requirements', 'req-both-1'), {
        id: 'req-both-1', requirementCode: 'RFQ-2001', buyerId: 'both-u1',
        buyerName: 'User both', buyerCompany: 'both Industries',
        title: 'Need 10 MT Aluminium Ingots', categorySlug: 'aluminium',
        status: 'open', createdAt: NOW,
      }));
      await assertSucceeds(setDoc(doc(both, 'users', 'both-u1', 'wishlist', 'lst-emu-1'), {
        uid: 'both-u1', listingId: 'lst-emu-1', title: 'CNC', savedAt: serverTimestamp(),
      }));
      await assertSucceeds(setDoc(doc(both, 'users', 'both-u1', 'savedSearches', 'sq_cnc_1'), {
        uid: 'both-u1', queryText: 'cnc', createdAt: serverTimestamp(),
      }));
      // Updating existing savedSearch must fail (allow update: if false)
      await assertFails(setDoc(doc(both, 'users', 'both-u1', 'savedSearches', 'sq_cnc_1'), {
        uid: 'both-u1', queryText: 'cnc', createdAt: serverTimestamp(),
      }));
      // Enquiry on another seller's listing
      await assertSucceeds(setDoc(doc(both, 'productInquiries', 'inq-both-1'), {
        id: 'inq-both-1', listingId: 'lst-emu-1', buyerId: 'both-u1',
        sellerId: 'seller-u1', message: 'Requesting export FOB quote.', status: 'new', createdAt: NOW,
      }));
      const mySent = await assertSucceeds(
        getDocs(query(collection(both, 'productInquiries'), where('buyerId', '==', 'both-u1')))
      );
      assert.equal(mySent.size, 1);
    });

    await t.test('8. Super Admin governance, extended branding, free launch, KYC & audit immutability', async () => {
      // Category write
      await assertFails(setDoc(doc(buyer, 'categories', MISCELLANEOUS_CATEGORY.id), { ...MISCELLANEOUS_CATEGORY }));
      await assertSucceeds(setDoc(doc(admin, 'categories', MISCELLANEOUS_CATEGORY.id), { ...MISCELLANEOUS_CATEGORY }));

      // siteConfig/main with 5 extended branding keys
      await assertFails(setDoc(doc(buyer, 'siteConfig', 'main'), baseLegacySiteConfig()));
      await assertSucceeds(setDoc(doc(admin, 'siteConfig', 'main'), {
        ...baseLegacySiteConfig(),
        brandTaglines: { ...DEFAULT_BRAND_TAGLINES },
        visionTitle: DEFAULT_VISION_TITLE,
        visionStatement: DEFAULT_VISION_STATEMENT,
        missionTitle: DEFAULT_MISSION_TITLE,
        missionPoints: [...DEFAULT_MISSION_POINTS],
      }));
      const cfgSnap = await assertSucceeds(getDoc(doc(anon, 'siteConfig', 'main')));
      assert.equal(cfgSnap.data()?.brandTaglines?.hero, DEFAULT_BRAND_TAGLINES.hero);
      assert.equal(cfgSnap.data()?.missionPoints?.length, 4);

      // Free-launch settings
      await assertSucceeds(setDoc(doc(admin, 'siteConfig', 'settings'), {
        freeLaunchPhase: true, financialModulesEnabled: false,
        siteBannerText: 'Free Launch — First 2-3 Months',
      }));

      // Broadcast notification restricted to staff
      await assertFails(setDoc(doc(buyer, 'notifications', 'bc-bad'), {
        id: 'bc-bad', title: 'Hi', message: 'Spam', timestamp: NOW, read: false,
        type: 'system', isPublicBroadcast: true,
      }));
      await assertSucceeds(setDoc(doc(admin, 'notifications', 'bc-1'), {
        id: 'bc-1', title: 'Launch', message: 'Welcome', timestamp: NOW, read: false,
        type: 'system', isPublicBroadcast: true,
      }));

      // KYC submit & approve
      await assertSucceeds(setDoc(doc(seller, 'verifications', 'ver-1'), {
        id: 'ver-1', userId: 'seller-u1', status: 'pending', gstin: '27ABCDE1234F1Z5',
      }));
      await assertFails(getDoc(doc(stranger, 'verifications', 'ver-1')));
      await assertSucceeds(updateDoc(doc(admin, 'verifications', 'ver-1'), { status: 'approved' }));
      await assertSucceeds(updateDoc(doc(admin, 'users', 'seller-u1'), {
        status: 'verified', verificationStatus: 'approved', updatedAt: serverTimestamp(),
      }));

      // publicSellers: owner can write pending, cannot write verified (known rule constraint)
      await assertSucceeds(setDoc(doc(both, 'publicSellers', 'both-u1'), {
        sellerId: 'both-u1', name: 'Both', companyName: 'Both Co', status: 'pending', updatedAt: NOW,
      }));
      await assertFails(setDoc(doc(seller, 'publicSellers', 'seller-u1'), {
        sellerId: 'seller-u1', name: 'Seller', companyName: 'Mehta Precision', status: 'verified', updatedAt: NOW,
      }));
      await assertSucceeds(setDoc(doc(admin, 'publicSellers', 'seller-u1'), {
        sellerId: 'seller-u1', name: 'Seller', companyName: 'Mehta Precision', status: 'verified', updatedAt: NOW,
      }));

      // Activity logs are append-only even for Super Admin
      await assertSucceeds(setDoc(doc(buyer, 'activityLogs', 'log-1'), {
        id: 'log-1', actorId: 'buyer-u1', action: 'LOGIN_SUCCESS', entityType: 'user', timestamp: NOW,
      }));
      await assertFails(updateDoc(doc(admin, 'activityLogs', 'log-1'), { action: 'TAMPERED' }));
      await assertFails(deleteDoc(doc(admin, 'activityLogs', 'log-1')));
      await assertFails(getDoc(doc(stranger, 'activityLogs', 'log-1')));
    });
  } finally {
    await testEnv.cleanup();
  }
});

test('Phase 8 emulator suite — baseline live firestore.rules compatibility check', async (t) => {
  const emu = getEmulatorHostPort();
  const rut = emu ? await loadRulesUnitTesting() : null;
  if (!emu || !rut) {
    t.skip('FIRESTORE_EMULATOR_HOST or @firebase/rules-unit-testing unavailable.');
    return;
  }

  const { initializeTestEnvironment, assertFails, assertSucceeds } = rut;
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-gea-phase8-live-baseline',
    firestore: { host: emu.host, port: emu.port, rules: LIVE_RULES },
  });

  try {
    await testEnv.clearFirestore();
    const anon = testEnv.unauthenticatedContext().firestore();
    const seller = testEnv.authenticatedContext('seller-u1', { email: 'seller@test.local', email_verified: true }).firestore();
    const buyer = testEnv.authenticatedContext('buyer-u1', { email: 'buyer@test.local', email_verified: true }).firestore();
    const admin = testEnv.authenticatedContext('admin-u1', { email: 'globaleauction47@gmail.com', email_verified: true }).firestore();

    // Seed legacy media + inquiry without modifying live rules
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await testEnv.withSecurityRulesDisabled(async (ctx: any) => {
      const db = ctx.firestore() as typeof anon;
      await setDoc(doc(db, 'media', 'legacy-kyc'), {
        id: 'legacy-kyc', ownerUid: 'seller-u1', name: 'kyc.png', mimeType: 'image/png',
        dataUrl: TINY_PNG, createdAt: NOW,
      });
      await setDoc(doc(db, 'productInquiries', 'legacy-inq'), {
        id: 'legacy-inq', listingId: 'lst-1', buyerId: 'buyer-u1', sellerId: 'seller-u1',
        message: 'Hello', status: 'new', createdAt: NOW,
      });
    });

    // 1. Live rules allow anonymous GET on media/{id} (vulnerability fixed by phase2)
    await assertSucceeds(getDoc(doc(anon, 'media', 'legacy-kyc')));

    // 2. Live rules reject new media uploads containing visibility/purpose (blocks uploadService until phase2 deployed)
    await assertFails(setDoc(doc(seller, 'media', 'new-med'), {
      id: 'new-med', ownerUid: 'seller-u1', name: 'cnc.png', mimeType: 'image/png',
      dataUrl: TINY_PNG, visibility: 'public', purpose: 'listing_public', createdAt: NOW,
    }));

    // 3. Live rules reject productInquiries updates containing updatedAt (blocks inquiry reply/follow-up until phase2 deployed)
    await assertFails(updateDoc(doc(seller, 'productInquiries', 'legacy-inq'), {
      replyMessage: 'Reply', status: 'replied', updatedAt: NOW,
    }));

    // 4. Live rules accept legacy 12-key siteConfig/main, reject 5 extended branding keys (graceful fallback handles this)
    await assertSucceeds(setDoc(doc(admin, 'siteConfig', 'main'), baseLegacySiteConfig()));
    await assertFails(setDoc(doc(admin, 'siteConfig', 'main'), {
      ...baseLegacySiteConfig(), visionTitle: DEFAULT_VISION_TITLE,
    }));

    // 5. Live rules still allow listing create (incl. Price on Request & 29th category) and block self-approval
    await assertSucceeds(setDoc(doc(seller, 'listings', 'lst-live-1'), baseListing({ id: 'lst-live-1', price: 0 })));
    await assertFails(updateDoc(doc(seller, 'listings', 'lst-live-1'), { moderationStatus: 'approved' }));
    await assertSucceeds(setDoc(doc(buyer, 'quotations', 'qt-live-1'), {
      id: 'qt-live-1', listingId: 'lst-live-1', buyerId: 'buyer-u1', sellerId: 'seller-u1',
      status: 'requested', createdAt: NOW, updatedAt: NOW,
    }));
  } finally {
    await testEnv.cleanup();
  }
});
