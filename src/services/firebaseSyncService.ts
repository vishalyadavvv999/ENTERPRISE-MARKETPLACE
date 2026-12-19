import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { MarketplaceListing, User } from '../types';
import { clampStr, ensureUserDocsInFirestore, toSafeId, VALID_ID_REGEX } from './firestoreCore';

function searchQueryToDocId(queryText: string): string {
  const normalized = queryText.trim().toLowerCase();
  let hash = 5381;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = ((hash << 5) + hash) ^ normalized.charCodeAt(i);
  }
  const slug = normalized
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `sq_${slug || 'q'}_${(hash >>> 0).toString(36)}`;
}

function hasAuthenticatedFirebaseUser(expectedUid?: string): FirebaseUser | null {
  const current = auth.currentUser;
  if (!current) return null;
  if (expectedUid && current.uid !== expectedUid) return null;
  if (!VALID_ID_REGEX.test(current.uid)) return null;
  return current;
}

export async function ensureFirebaseUserProfile(
  fbUser: FirebaseUser,
  appUser?: Partial<User>
): Promise<void> {
  if (!VALID_ID_REGEX.test(fbUser.uid)) return;
  await ensureUserDocsInFirestore(fbUser, appUser);
}

export async function fetchCloudWishlistIds(uid: string): Promise<string[]> {
  if (!hasAuthenticatedFirebaseUser(uid)) return [];
  const path = `users/${uid}/wishlist`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'wishlist'), limit(100)));
    return snap.docs.map((d) => String(d.data()?.listingId || d.id)).filter(Boolean);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertCloudWishlistItem(
  uid: string,
  listing: Pick<MarketplaceListing, 'id' | 'title' | 'categoryName' | 'city' | 'price' | 'currency'>
): Promise<void> {
  const fbUser = hasAuthenticatedFirebaseUser(uid);
  if (!fbUser) return;

  const listingId = toSafeId(listing.id, 'lst');
  const path = `users/${uid}/wishlist/${listingId}`;
  const userRef = doc(db, 'users', uid);

  try {
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      await ensureUserDocsInFirestore(fbUser);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  try {
    await setDoc(doc(db, 'users', uid, 'wishlist', listingId), {
      uid,
      listingId,
      title: clampStr(listing.title, 200, 'Industrial Listing'),
      categoryName: clampStr(listing.categoryName, 80, 'Industrial'),
      city: clampStr(listing.city, 80, 'India'),
      price: typeof listing.price === 'number' && listing.price >= 0 ? listing.price : 0,
      currency: clampStr(listing.currency, 8, 'INR'),
      savedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeCloudWishlistItem(uid: string, rawListingId: string): Promise<void> {
  if (!hasAuthenticatedFirebaseUser(uid)) return;
  const listingId = toSafeId(rawListingId, 'lst');
  const path = `users/${uid}/wishlist/${listingId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'wishlist', listingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCloudSavedSearches(uid: string): Promise<string[]> {
  if (!hasAuthenticatedFirebaseUser(uid)) return [];
  const path = `users/${uid}/savedSearches`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'savedSearches'), limit(50)));
    return snap.docs.map((d) => clampStr(d.data()?.queryText, 160, '')).filter(Boolean);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudSearchQuery(uid: string, queryText: string): Promise<void> {
  const fbUser = hasAuthenticatedFirebaseUser(uid);
  if (!fbUser) return;
  const clean = clampStr(queryText, 160);
  if (!clean) return;

  const searchId = searchQueryToDocId(clean);
  const path = `users/${uid}/savedSearches/${searchId}`;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (!userSnap.exists()) {
      await ensureUserDocsInFirestore(fbUser);
    }
    const searchRef = doc(db, 'users', uid, 'savedSearches', searchId);
    const existingSearchSnap = await getDoc(searchRef);
    if (!existingSearchSnap.exists()) {
      await setDoc(searchRef, {
        uid,
        queryText: clean,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeCloudSearchQuery(uid: string, queryText: string): Promise<void> {
  if (!hasAuthenticatedFirebaseUser(uid)) return;
  const clean = clampStr(queryText, 160);
  if (!clean) return;
  const searchId = searchQueryToDocId(clean);
  const path = `users/${uid}/savedSearches/${searchId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedSearches', searchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCloudBuyerEnquiry(
  uid: string,
  payload: {
    companyName: string;
    interestedMaterial: string;
    inquiryMessage: string;
  }
): Promise<string | null> {
  if (!hasAuthenticatedFirebaseUser(uid)) return null;
  const inquiryId = toSafeId(`inq_${Date.now()}_${uid.slice(0, 8)}`, 'inq');
  const path = `inquiries/${inquiryId}`;

  const companyName = clampStr(payload.companyName, 160, 'Verified Buyer');
  const interestedMaterial = clampStr(payload.interestedMaterial, 160, 'Industrial Material');
  const inquiryMessage = clampStr(payload.inquiryMessage, 2000, '');
  if (companyName.length < 2 || interestedMaterial.length < 2 || inquiryMessage.length < 5) {
    return null;
  }

  try {
    await setDoc(doc(db, 'inquiries', inquiryId), {
      buyerUid: uid,
      companyName,
      interestedMaterial,
      inquiryMessage,
      status: 'new',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return inquiryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyCloudEnquiries(uid: string) {
  if (!hasAuthenticatedFirebaseUser(uid)) return [];
  const path = 'inquiries';
  try {
    const snap = await getDocs(
      query(collection(db, 'inquiries'), where('buyerUid', '==', uid), limit(50))
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
