import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CANONICAL_UNIVERSITIES,
  calculateHaversineKm,
  LAHORE_AREAS,
} from '../constants/lahoreData';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { calculateFeeBreakdown, generateSandboxReference } from '../lib/paymentAdapter';
import {
  AppNotification,
  AuditLogEntry,
  BLUEPRINT_LIMITS,
  ChatMessage,
  FamilyProfile,
  PaymentGatewayId,
  PaymentTransaction,
  ReviewItem,
  SafetyReport,
  TaskCategory,
  TaskCheckIn,
  TaskItem,
  TaskOffer,
  TaskPrivateDetails,
  TaskStatus,
  University,
  UserPrivateInfo,
  UserProfile,
} from '../types';

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).substring(2, 9);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function stripUndefined<T extends object>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

export function timestampToMs(val: unknown): number {
  if (!val) return 0;
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export function formatRelativeTime(val: unknown): string {
  const ms = timestampToMs(val);
  if (!ms) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

// 1. User Bootstrap & Profile Management
const inFlightUserBootstraps = new Map<
  string,
  Promise<{ profile: UserProfile; privateInfo: UserPrivateInfo }>
>();

export async function ensureUserDocuments(params: {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
}): Promise<{ profile: UserProfile; privateInfo: UserPrivateInfo }> {
  const existingPromise = inFlightUserBootstraps.get(params.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const run = (async (): Promise<{ profile: UserProfile; privateInfo: UserPrivateInfo }> => {
    const userPath = `users/${params.uid}`;
    const privatePath = `users/${params.uid}/private/info`;
    const userRef = doc(db, 'users', params.uid);
    const privateRef = doc(db, 'users', params.uid, 'private', 'info');

    const rawName = (params.displayName || '').trim();
    const safeDisplayName = (rawName.length >= 2 ? rawName : 'Madadgaaar Member').slice(
      0,
      BLUEPRINT_LIMITS.DISPLAY_NAME_MAX
    );
    const rawEmail = (params.email || '').trim();
    const safeEmail = (rawEmail.length >= 3 ? rawEmail : `${params.uid}@madadgaaar.local`).slice(0, 160);
    const isBootstrapAdminEmail = safeEmail.toLowerCase() === 'connectwithkt5@gmail.com';
    const defaultArea = LAHORE_AREAS[0];

    let profileSnap;
    try {
      profileSnap = await getDoc(userRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, userPath);
    }

    if (!profileSnap.exists()) {
      const newProfile: UserProfile = stripUndefined<UserProfile>({
        uid: params.uid,
        displayName: safeDisplayName,
        photoURL: params.photoURL ? params.photoURL.slice(0, 500) : undefined,
        bio: 'Lahore community member available for trusted local errands and assistance.',
        city: 'Lahore',
        area: defaultArea.name,
        role: isBootstrapAdminEmail ? 'admin' : 'user',
        accountMode: 'both',
        verificationLevel: 'basic',
        ratingAvg: 5,
        ratingCount: 0,
        completedTasksCount: 0,
        helperAvailable: true,
        workingRadiusKm: 8,
        lat: defaultArea.lat,
        lng: defaultArea.lng,
        suspended: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      try {
        await setDoc(userRef, newProfile);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, userPath);
      }
    }

    let privateSnap;
    try {
      privateSnap = await getDoc(privateRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, privatePath);
    }

    if (!privateSnap.exists()) {
      const newPrivate: UserPrivateInfo = {
        uid: params.uid,
        email: safeEmail,
        phone: '',
        phoneVerified: false,
        cnicStatus: 'none',
        savedPaymentMethod: 'jazzcash',
        paymentAccountLabel: 'Sandbox Wallet',
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(privateRef, newPrivate);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, privatePath);
      }
    }

    const finalProfileSnap = await getDoc(userRef);
    const finalPrivateSnap = await getDoc(privateRef);
    return {
      profile: finalProfileSnap.data() as UserProfile,
      privateInfo: finalPrivateSnap.data() as UserPrivateInfo,
    };
  })();

  inFlightUserBootstraps.set(params.uid, run);
  try {
    return await run;
  } finally {
    inFlightUserBootstraps.delete(params.uid);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<UserProfile>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const cleaned = stripUndefined({
      ...updates,
      displayName: updates.displayName?.slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
      bio: updates.bio?.slice(0, BLUEPRINT_LIMITS.BIO_MAX),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', uid), cleaned);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserPrivateInfo(
  uid: string,
  updates: Partial<UserPrivateInfo>
): Promise<void> {
  const path = `users/${uid}/private/info`;
  try {
    const cleaned = stripUndefined({
      ...updates,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), cleaned);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// 2. Universities Catalog & Student Verification
export async function ensureCanonicalUniversities(): Promise<void> {
  try {
    const snap = await getDocs(
      query(collection(db, 'universities'), where('active', '==', true), limit(2))
    );
    if (!snap.empty) return;
    for (const uni of CANONICAL_UNIVERSITIES) {
      await setDoc(doc(db, 'universities', uni.id), {
        ...uni,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    // Non-fatal if rules prevent non-admin overwrite of existing docs
    console.warn('University catalog check:', err);
  }
}

export async function verifyUniversityStudent(params: {
  uid: string;
  university: University;
  universityEmail: string;
  studentIdNumber: string;
  department: string;
}): Promise<void> {
  await ensureCanonicalUniversities();
  await updateUserPrivateInfo(params.uid, {
    universityEmail: params.universityEmail.trim().slice(0, 160),
    studentIdNumber: params.studentIdNumber.trim().slice(0, 48),
  });
  await updateUserProfile(params.uid, {
    universityId: params.university.id,
    universityName: params.university.shortName,
    department: params.department.slice(0, 120),
    verificationLevel: 'student_verified',
  });
}

// 3. Family Member Profiles (Overseas Assistance)
export async function saveFamilyProfile(
  uid: string,
  input: Omit<FamilyProfile, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<string> {
  const id = input.id || makeId('fam');
  const path = `users/${uid}/familyProfiles/${id}`;
  const ref = doc(db, 'users', uid, 'familyProfiles', id);
  try {
    if (input.id) {
      await updateDoc(
        ref,
        stripUndefined({
          memberName: input.memberName.trim().slice(0, 80),
          relationship: input.relationship.trim().slice(0, 40),
          area: input.area.trim().slice(0, 80),
          privateAddress: input.privateAddress.trim().slice(0, BLUEPRINT_LIMITS.PRIVATE_ADDRESS_MAX),
          emergencyContactName: input.emergencyContactName.trim().slice(0, 80),
          emergencyContactPhone: input.emergencyContactPhone.trim().slice(0, 32),
          mobilityNotes: input.mobilityNotes?.trim().slice(0, 300),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await setDoc(
        ref,
        stripUndefined({
          id,
          ownerUid: uid,
          memberName: input.memberName.trim().slice(0, 80),
          relationship: input.relationship.trim().slice(0, 40),
          area: input.area.trim().slice(0, 80),
          privateAddress: input.privateAddress.trim().slice(0, BLUEPRINT_LIMITS.PRIVATE_ADDRESS_MAX),
          emergencyContactName: input.emergencyContactName.trim().slice(0, 80),
          emergencyContactPhone: input.emergencyContactPhone.trim().slice(0, 32),
          mobilityNotes: input.mobilityNotes?.trim().slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, input.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteFamilyProfile(uid: string, profileId: string): Promise<void> {
  const path = `users/${uid}/familyProfiles/${profileId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'familyProfiles', profileId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// 4. Tasks CRUD & Private Address Details
export interface CreateTaskPayload {
  requesterUid: string;
  requesterName: string;
  requesterVerified: boolean;
  category: TaskCategory;
  subCategory: string;
  title: string;
  description: string;
  pricingMode: 'fixed' | 'open_to_offers';
  proposedAmountPkr: number;
  urgency: 'flexible' | 'today' | 'urgent';
  scheduledDate?: string;
  scheduledTime?: string;
  estimatedDurationMin?: number;
  pickupArea: string;
  pickupLat?: number;
  pickupLng?: number;
  dropoffArea: string;
  dropoffLat?: number;
  dropoffLng?: number;
  universityId?: string;
  universityName?: string;
  department?: string;
  campusGate?: string;
  specialInstructions?: string;
  medicalDisclaimerAck?: boolean;
  // Private fields stored strictly in tasks/{id}/private/details
  exactPickupAddress?: string;
  exactDropoffAddress?: string;
  familyMemberName?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  publishAsDraft?: boolean;
}

export function todayLocalYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isTaskAvailableForOffers(task: TaskItem): boolean {
  if (task.selectedHelperUid) return false;
  if (!['open', 'offers_received', 'negotiating'].includes(task.status)) return false;
  if (task.scheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(task.scheduledDate)) {
    if (task.scheduledDate < todayLocalYmd()) return false;
  }
  return true;
}

export function subscribeVisibleTasks(
  uid: string,
  onUpdate: (tasks: TaskItem[]) => void
): () => void {
  let categoryTasks: TaskItem[] = [];
  let ownTasks: TaskItem[] = [];
  let helperTasks: TaskItem[] = [];

  const emitMerged = () => {
    const map = new Map<string, TaskItem>();
    for (const t of [...categoryTasks, ...ownTasks, ...helperTasks]) {
      map.set(t.id, t);
    }
    const merged = Array.from(map.values()).sort(
      (a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt)
    );
    onUpdate(merged);
  };

  const unsubCat = onSnapshot(
    query(collection(db, 'tasks'), where('category', 'in', ['citywide', 'overseas', 'university'])),
    (snap) => {
      categoryTasks = snap.docs.map((d) => d.data() as TaskItem);
      emitMerged();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'tasks (categories)')
  );

  const unsubOwn = onSnapshot(
    query(collection(db, 'tasks'), where('requesterUid', '==', uid)),
    (snap) => {
      ownTasks = snap.docs.map((d) => d.data() as TaskItem);
      emitMerged();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'tasks (mine)')
  );

  const unsubAssigned = onSnapshot(
    query(collection(db, 'tasks'), where('selectedHelperUid', '==', uid)),
    (snap) => {
      helperTasks = snap.docs.map((d) => d.data() as TaskItem);
      emitMerged();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'tasks (assigned)')
  );

  return () => {
    unsubCat();
    unsubOwn();
    unsubAssigned();
  };
}

export function subscribeAllPublicUsers(
  onUpdate: (users: UserProfile[]) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'users'), where('role', 'in', ['user', 'admin'])),
    (snap) => {
      onUpdate(snap.docs.map((d) => d.data() as UserProfile));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'users (public)')
  );
}

export async function createTaskWithPrivateDetails(payload: CreateTaskPayload): Promise<string> {
  const taskId = makeId('tsk');
  const taskPath = `tasks/${taskId}`;
  const privatePath = `tasks/${taskId}/private/details`;
  const distKm = calculateHaversineKm(
    payload.pickupLat,
    payload.pickupLng,
    payload.dropoffLat,
    payload.dropoffLng
  );
  const rawRequester = (payload.requesterName || '').trim();
  const safeRequesterName = (
    rawRequester.length >= 2 ? rawRequester : 'Madadgaaar Member'
  ).slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);
  const safeDuration =
    typeof payload.estimatedDurationMin === 'number' && !Number.isNaN(payload.estimatedDurationMin)
      ? Math.max(5, Math.min(1440, Math.round(payload.estimatedDurationMin)))
      : undefined;

  const taskDoc: TaskItem = stripUndefined<TaskItem>({
    id: taskId,
    requesterUid: payload.requesterUid,
    requesterName: safeRequesterName,
    requesterVerified: payload.requesterVerified,
    category: payload.category,
    subCategory: payload.subCategory.trim().slice(0, 60),
    title: payload.title.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
    description: payload.description.trim().slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
    status: payload.publishAsDraft ? 'draft' : 'open',
    pricingMode: payload.pricingMode,
    proposedAmountPkr: Math.max(0, Math.min(BLUEPRINT_LIMITS.MAX_AMOUNT_PKR, Math.round(payload.proposedAmountPkr))),
    urgency: payload.urgency,
    scheduledDate: payload.scheduledDate?.trim() ? payload.scheduledDate.trim().slice(0, 24) : undefined,
    scheduledTime: payload.scheduledTime?.trim() ? payload.scheduledTime.trim().slice(0, 24) : undefined,
    estimatedDurationMin: safeDuration,
    pickupArea: payload.pickupArea.trim().slice(0, 100),
    pickupLat: payload.pickupLat,
    pickupLng: payload.pickupLng,
    dropoffArea: payload.dropoffArea.trim().slice(0, 100),
    dropoffLat: payload.dropoffLat,
    dropoffLng: payload.dropoffLng,
    distanceKm: distKm,
    universityId: payload.universityId?.trim() ? payload.universityId.trim().slice(0, 64) : undefined,
    universityName: payload.universityName?.trim() ? payload.universityName.trim().slice(0, 120) : undefined,
    department: payload.department?.trim() ? payload.department.trim().slice(0, 120) : undefined,
    campusGate: payload.campusGate?.trim() ? payload.campusGate.trim().slice(0, 80) : undefined,
    specialInstructions: payload.specialInstructions?.trim()
      ? payload.specialInstructions.trim().slice(0, BLUEPRINT_LIMITS.INSTRUCTIONS_MAX)
      : undefined,
    paymentStatus: 'unpaid',
    medicalDisclaimerAck: payload.category === 'overseas' ? Boolean(payload.medicalDisclaimerAck) : undefined,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'tasks', taskId), taskDoc);
    if (
      payload.exactPickupAddress?.trim() ||
      payload.exactDropoffAddress?.trim() ||
      payload.emergencyContactName?.trim() ||
      payload.emergencyContactPhone?.trim() ||
      payload.familyMemberName?.trim()
    ) {
      const privDoc: TaskPrivateDetails = stripUndefined({
        taskId,
        requesterUid: payload.requesterUid,
        exactPickupAddress: payload.exactPickupAddress?.trim()
          ? payload.exactPickupAddress.trim().slice(0, 240)
          : undefined,
        exactDropoffAddress: payload.exactDropoffAddress?.trim()
          ? payload.exactDropoffAddress.trim().slice(0, 240)
          : undefined,
        familyMemberName: payload.familyMemberName?.trim()
          ? payload.familyMemberName.trim().slice(0, 80)
          : undefined,
        emergencyContactName: payload.emergencyContactName?.trim()
          ? payload.emergencyContactName.trim().slice(0, 80)
          : undefined,
        emergencyContactPhone: payload.emergencyContactPhone?.trim()
          ? payload.emergencyContactPhone.trim().slice(0, 32)
          : undefined,
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'tasks', taskId, 'private', 'details'), privDoc);
    }
    return taskId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${taskPath} / ${privatePath}`);
  }
}

export async function updateTaskFields(
  taskId: string,
  updates: Partial<TaskItem>
): Promise<void> {
  const path = `tasks/${taskId}`;
  try {
    await updateDoc(
      doc(db, 'tasks', taskId),
      stripUndefined({
        ...updates,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function getTaskPrivateDetails(taskId: string): Promise<TaskPrivateDetails | null> {
  const path = `tasks/${taskId}/private/details`;
  try {
    const snap = await getDoc(doc(db, 'tasks', taskId, 'private', 'details'));
    return snap.exists() ? (snap.data() as TaskPrivateDetails) : null;
  } catch {
    // Expected when user is not requester, selected helper, or admin
    return null;
  }
}

// 5. Offers & Negotiation
export async function submitTaskOffer(params: {
  task: TaskItem;
  helper: UserProfile;
  amountPkr: number;
  message?: string;
  expectedCompletionTime?: string;
}): Promise<string> {
  if (params.task.requesterUid === params.helper.uid) {
    throw new Error('You cannot send an offer on your own task.');
  }
  if (
    params.task.selectedHelperUid ||
    !['open', 'offers_received', 'negotiating'].includes(params.task.status)
  ) {
    throw new Error('This task is no longer accepting new offers.');
  }
  const amount = Math.round(params.amountPkr);
  if (
    Number.isNaN(amount) ||
    amount < BLUEPRINT_LIMITS.MIN_OFFER_PKR ||
    amount > BLUEPRINT_LIMITS.MAX_AMOUNT_PKR
  ) {
    throw new Error(
      `Offer amount must be between PKR ${BLUEPRINT_LIMITS.MIN_OFFER_PKR} and PKR ${BLUEPRINT_LIMITS.MAX_AMOUNT_PKR.toLocaleString('en-PK')}.`
    );
  }

  // Prevent duplicate active offers from the same helper on the same task
  const existingSnap = await getDocs(
    query(collection(db, 'tasks', params.task.id, 'offers'), where('taskId', '==', params.task.id))
  );
  const hasActiveOffer = existingSnap.docs.some((d) => {
    const o = d.data() as TaskOffer;
    return (
      o.helperUid === params.helper.uid &&
      (o.status === 'pending' || o.status === 'countered' || o.status === 'accepted')
    );
  });
  if (hasActiveOffer) {
    throw new Error('You already have an active offer on this task. You can update it from My Offers or Task Details.');
  }

  const offerId = makeId('ofr');
  const path = `tasks/${params.task.id}/offers/${offerId}`;
  const offer: TaskOffer = stripUndefined<TaskOffer>({
    id: offerId,
    taskId: params.task.id,
    requesterUid: params.task.requesterUid,
    taskTitle: params.task.title.slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
    taskCategory: params.task.category,
    taskPickupArea: params.task.pickupArea.slice(0, 100),
    taskDropoffArea: params.task.dropoffArea.slice(0, 100),
    helperUid: params.helper.uid,
    helperName: params.helper.displayName.slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
    helperPhotoURL: params.helper.photoURL ? params.helper.photoURL.slice(0, 500) : undefined,
    helperRating: params.helper.ratingAvg ?? 5,
    helperVerified: params.helper.verificationLevel !== 'unverified',
    amountPkr: amount,
    message: params.message?.trim() ? params.message.trim().slice(0, BLUEPRINT_LIMITS.OFFER_MESSAGE_MAX) : undefined,
    expectedCompletionTime: params.expectedCompletionTime?.trim()
      ? params.expectedCompletionTime.trim().slice(0, 80)
      : undefined,
    seenByOwner: false,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'tasks', params.task.id, 'offers', offerId), offer);
    if (params.task.status === 'open') {
      await updateDoc(doc(db, 'tasks', params.task.id), {
        status: 'offers_received',
        updatedAt: serverTimestamp(),
      });
    }
    await createNotification({
      recipientUid: params.task.requesterUid,
      title: 'New offer received',
      body: `${params.helper.displayName} offered PKR ${offer.amountPkr.toLocaleString('en-PK')} for "${params.task.title}".`,
      type: 'offer',
      taskId: params.task.id,
    });
    return offerId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function counterOffer(params: {
  task: TaskItem;
  offer: TaskOffer;
  counterAmountPkr: number;
}): Promise<void> {
  const path = `tasks/${params.task.id}/offers/${params.offer.id}`;
  try {
    await updateDoc(doc(db, 'tasks', params.task.id, 'offers', params.offer.id), {
      counterAmountPkr: Math.max(BLUEPRINT_LIMITS.MIN_OFFER_PKR, Math.round(params.counterAmountPkr)),
      status: 'countered',
      seenByOwner: true,
      updatedAt: serverTimestamp(),
    });
    if (params.task.status === 'open' || params.task.status === 'offers_received') {
      await updateDoc(doc(db, 'tasks', params.task.id), {
        status: 'negotiating',
        updatedAt: serverTimestamp(),
      });
    }
    await createNotification({
      recipientUid: params.offer.helperUid,
      title: 'Counteroffer received',
      body: `Requester proposed PKR ${Math.round(params.counterAmountPkr).toLocaleString('en-PK')} for "${params.task.title}".`,
      type: 'offer',
      taskId: params.task.id,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateOwnOffer(params: {
  taskId: string;
  offerId: string;
  amountPkr?: number;
  message?: string;
  expectedCompletionTime?: string;
  status: 'pending' | 'withdrawn';
}): Promise<void> {
  const path = `tasks/${params.taskId}/offers/${params.offerId}`;
  try {
    await updateDoc(
      doc(db, 'tasks', params.taskId, 'offers', params.offerId),
      stripUndefined({
        amountPkr: params.amountPkr,
        message: params.message?.trim() ? params.message.trim().slice(0, BLUEPRINT_LIMITS.OFFER_MESSAGE_MAX) : undefined,
        expectedCompletionTime: params.expectedCompletionTime?.trim()
          ? params.expectedCompletionTime.trim().slice(0, 80)
          : undefined,
        status: params.status,
        seenByOwner: params.status === 'pending' ? false : true,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function rejectTaskOffer(params: {
  taskTitle: string;
  offer: TaskOffer;
  rejectionReason?: string;
}): Promise<void> {
  const path = `tasks/${params.offer.taskId}/offers/${params.offer.id}`;
  try {
    await updateDoc(
      doc(db, 'tasks', params.offer.taskId, 'offers', params.offer.id),
      stripUndefined({
        status: 'rejected',
        seenByOwner: true,
        rejectionReason: params.rejectionReason?.trim()
          ? params.rejectionReason.trim().slice(0, 200)
          : undefined,
        updatedAt: serverTimestamp(),
      })
    );
    await createNotification({
      recipientUid: params.offer.helperUid,
      title: 'Offer declined',
      body: `Your offer of PKR ${params.offer.amountPkr.toLocaleString('en-PK')} for "${params.taskTitle}" was declined.`,
      type: 'offer',
      taskId: params.offer.taskId,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markOffersSeenByOwner(offers: TaskOffer[]): Promise<void> {
  const unseen = offers.filter(
    (o) => o.seenByOwner === false && (o.status === 'pending' || o.status === 'countered')
  );
  if (unseen.length === 0) return;
  const batch = writeBatch(db);
  for (const o of unseen.slice(0, 50)) {
    batch.update(doc(db, 'tasks', o.taskId, 'offers', o.id), {
      seenByOwner: true,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    console.warn('Could not mark offers seen:', err);
  }
}

export async function acceptOfferAndLockTask(params: {
  task: TaskItem;
  offer: TaskOffer;
  allOffers?: TaskOffer[];
}): Promise<void> {
  if (params.task.selectedHelperUid) {
    throw new Error('A helper is already assigned to this task.');
  }
  const agreed = params.offer.counterAmountPkr || params.offer.amountPkr;
  const fees = calculateFeeBreakdown(agreed);
  const visitOtp = String(Math.floor(1000 + Math.random() * 9000));
  const batch = writeBatch(db);

  // Ensure we fetch all offers on this task so every other pending offer is cleanly rejected
  const taskOffersSnap = await getDocs(
    query(collection(db, 'tasks', params.task.id, 'offers'), where('taskId', '==', params.task.id))
  );
  const taskOffers = taskOffersSnap.empty
    ? params.allOffers || [params.offer]
    : taskOffersSnap.docs.map((d) => d.data() as TaskOffer);

  try {
    batch.update(doc(db, 'tasks', params.task.id), {
      status: 'helper_selected',
      selectedHelperUid: params.offer.helperUid,
      selectedHelperName: params.offer.helperName,
      selectedOfferId: params.offer.id,
      agreedAmountPkr: fees.grossAmountPkr,
      platformFeePkr: fees.platformFeePkr,
      visitOtp,
      updatedAt: serverTimestamp(),
    });

    const declinedHelpers: string[] = [];
    for (const o of taskOffers) {
      if (o.id === params.offer.id) {
        batch.update(doc(db, 'tasks', params.task.id, 'offers', o.id), {
          status: 'accepted',
          seenByOwner: true,
          updatedAt: serverTimestamp(),
        });
      } else if (o.status === 'pending' || o.status === 'countered') {
        batch.update(doc(db, 'tasks', params.task.id, 'offers', o.id), {
          status: 'rejected',
          seenByOwner: true,
          updatedAt: serverTimestamp(),
        });
        declinedHelpers.push(o.helperUid);
      }
    }

    await batch.commit();

    await createNotification({
      recipientUid: params.offer.helperUid,
      title: 'Offer accepted — Task Assigned!',
      body: `You were selected for "${params.task.title}" at PKR ${fees.grossAmountPkr.toLocaleString('en-PK')}.`,
      type: 'status',
      taskId: params.task.id,
    });

    for (const helperUid of declinedHelpers) {
      await createNotification({
        recipientUid: helperUid,
        title: 'Task assigned to another helper',
        body: `"${params.task.title}" has been assigned to another helper.`,
        type: 'offer',
        taskId: params.task.id,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `tasks/${params.task.id}`);
  }
}

function subscribeOffersAcrossTaskIds(
  taskIds: string[],
  filterFn: (offer: TaskOffer) => boolean,
  onUpdate: (offers: TaskOffer[]) => void
): () => void {
  const uniqueTaskIds = Array.from(new Set(taskIds.filter(Boolean)));
  if (uniqueTaskIds.length === 0) {
    onUpdate([]);
    return () => {};
  }

  const offersByTask = new Map<string, TaskOffer[]>();
  const emitMerged = () => {
    const merged: TaskOffer[] = [];
    for (const list of offersByTask.values()) {
      merged.push(...list);
    }
    merged.sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
    onUpdate(merged);
  };

  const unsubs = uniqueTaskIds.map((taskId) =>
    onSnapshot(
      query(collection(db, 'tasks', taskId, 'offers'), where('taskId', '==', taskId)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as TaskOffer).filter(filterFn);
        offersByTask.set(taskId, list);
        emitMerged();
      },
      (err) => {
        console.warn(`Offer subscription warning for tasks/${taskId}/offers:`, err);
      }
    )
  );

  return () => {
    for (const unsub of unsubs) unsub();
  };
}

export function subscribeReceivedOffers(
  requesterTaskIds: string[],
  onUpdate: (offers: TaskOffer[]) => void
): () => void {
  return subscribeOffersAcrossTaskIds(requesterTaskIds, () => true, onUpdate);
}

export function subscribeMyOffers(
  helperUid: string,
  candidateTaskIds: string[],
  onUpdate: (offers: TaskOffer[]) => void
): () => void {
  return subscribeOffersAcrossTaskIds(
    candidateTaskIds,
    (offer) => offer.helperUid === helperUid,
    onUpdate
  );
}

// 6. Real-Time Chat Messages
export async function sendChatMessage(params: {
  taskId: string;
  senderUid: string;
  senderName: string;
  recipientUid: string;
  text: string;
  messageType?: 'text' | 'offer' | 'checkin' | 'system';
  offerAmountPkr?: number;
}): Promise<void> {
  const msgId = makeId('msg');
  const path = `tasks/${params.taskId}/messages/${msgId}`;
  const msgDoc: ChatMessage = stripUndefined({
    id: msgId,
    taskId: params.taskId,
    senderUid: params.senderUid,
    senderName: params.senderName.slice(0, 80),
    recipientUid: params.recipientUid,
    text: params.text.trim().slice(0, BLUEPRINT_LIMITS.MESSAGE_MAX),
    messageType: params.messageType || 'text',
    offerAmountPkr: params.offerAmountPkr,
    readByRecipient: false,
    createdAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'tasks', params.taskId, 'messages', msgId), msgDoc);
    await createNotification({
      recipientUid: params.recipientUid,
      title: `New message from ${params.senderName}`,
      body: params.text.trim().slice(0, 140),
      type: 'chat',
      taskId: params.taskId,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeTaskMessages(
  taskId: string,
  currentUid: string,
  isAdminUser: boolean,
  onUpdate: (messages: ChatMessage[]) => void
): () => void {
  const colRef = collection(db, 'tasks', taskId, 'messages');

  if (isAdminUser) {
    return onSnapshot(
      colRef,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ChatMessage)
          .sort((a, b) => timestampToMs(a.createdAt) - timestampToMs(b.createdAt));
        onUpdate(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `tasks/${taskId}/messages`)
    );
  }

  let sentDocs: ChatMessage[] = [];
  let recvDocs: ChatMessage[] = [];

  const emitMerged = () => {
    const map = new Map<string, ChatMessage>();
    for (const m of [...sentDocs, ...recvDocs]) {
      map.set(m.id, m);
    }
    const merged = Array.from(map.values()).sort(
      (a, b) => timestampToMs(a.createdAt) - timestampToMs(b.createdAt)
    );
    onUpdate(merged);
  };

  const unsubSent = onSnapshot(
    query(colRef, where('taskId', '==', taskId), where('senderUid', '==', currentUid)),
    (snap) => {
      sentDocs = snap.docs.map((d) => d.data() as ChatMessage);
      emitMerged();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `tasks/${taskId}/messages`)
  );

  const unsubRecv = onSnapshot(
    query(colRef, where('taskId', '==', taskId), where('recipientUid', '==', currentUid)),
    (snap) => {
      recvDocs = snap.docs.map((d) => d.data() as ChatMessage);
      emitMerged();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `tasks/${taskId}/messages`)
  );

  return () => {
    unsubSent();
    unsubRecv();
  };
}

// 7. Check-Ins & Task Progression
export async function recordTaskCheckIn(params: {
  task: TaskItem;
  helperUid: string;
  type: 'arrived' | 'in_progress' | 'completed' | 'checkout';
  note?: string;
  areaLabel?: string;
  otpInput?: string;
}): Promise<{ otpMatched: boolean }> {
  const checkInId = makeId('chk');
  const path = `tasks/${params.task.id}/checkIns/${checkInId}`;
  const otpMatched =
    !params.task.visitOtp ||
    !params.otpInput ||
    params.otpInput.trim() === params.task.visitOtp;

  const checkIn: TaskCheckIn = stripUndefined({
    id: checkInId,
    taskId: params.task.id,
    helperUid: params.helperUid,
    type: params.type,
    note: params.note?.trim().slice(0, 400),
    areaLabel: params.areaLabel?.trim().slice(0, 100),
    otpVerified: params.type === 'checkout' || params.type === 'completed' ? otpMatched : undefined,
    createdAt: serverTimestamp(),
  });

  const nextStatus: TaskStatus =
    params.type === 'arrived' || params.type === 'in_progress'
      ? 'in_progress'
      : 'completed';

  const nowIso = new Date().toISOString();
  try {
    await setDoc(doc(db, 'tasks', params.task.id, 'checkIns', checkInId), checkIn);
    await updateDoc(
      doc(db, 'tasks', params.task.id),
      stripUndefined({
        status: nextStatus,
        checkInAt: params.type === 'arrived' ? nowIso : params.task.checkInAt,
        checkOutAt: params.type === 'checkout' || params.type === 'completed' ? nowIso : params.task.checkOutAt,
        visitSummary:
          params.type === 'checkout' || params.type === 'completed'
            ? params.note?.trim().slice(0, 600)
            : params.task.visitSummary,
        updatedAt: serverTimestamp(),
      })
    );
    await createNotification({
      recipientUid: params.task.requesterUid,
      title: `Task update: ${params.type.replace('_', ' ')}`,
      body: `${params.task.selectedHelperName || 'Helper'} logged "${params.type}" for "${params.task.title}".`,
      type: 'status',
      taskId: params.task.id,
    });
    return { otpMatched };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// 8. Sandbox Payments & Payouts
export async function authorizeSandboxPayment(params: {
  task: TaskItem;
  gateway: PaymentGatewayId;
}): Promise<string> {
  if (!params.task.selectedHelperUid) {
    throw new Error('Select a helper before confirming payment.');
  }
  const amount = params.task.agreedAmountPkr || params.task.proposedAmountPkr;
  const fees = calculateFeeBreakdown(amount);
  const txId = makeId('tx');
  const referenceCode = generateSandboxReference(params.gateway);
  const tx: PaymentTransaction = {
    id: txId,
    taskId: params.task.id,
    taskTitle: params.task.title.slice(0, 140),
    payerUid: params.task.requesterUid,
    payeeUid: params.task.selectedHelperUid,
    grossAmountPkr: fees.grossAmountPkr,
    platformFeePkr: fees.platformFeePkr,
    netPayoutPkr: fees.netPayoutPkr,
    gateway: params.gateway,
    status: 'sandbox_authorized',
    referenceCode,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'transactions', txId), tx);
    await updateDoc(doc(db, 'tasks', params.task.id), {
      status: 'confirmed',
      paymentMethod: params.gateway,
      paymentStatus: 'sandbox_authorized',
      platformFeePkr: fees.platformFeePkr,
      agreedAmountPkr: fees.grossAmountPkr,
      updatedAt: serverTimestamp(),
    });
    await createNotification({
      recipientUid: params.task.selectedHelperUid,
      title: 'Task confirmed (Sandbox Payment)',
      body: `Requester confirmed "${params.task.title}" via ${params.gateway}. Reference: ${referenceCode}.`,
      type: 'payment',
      taskId: params.task.id,
    });
    return txId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `transactions/${txId}`);
  }
}

export async function releaseSandboxPayment(params: {
  task: TaskItem;
  transaction: PaymentTransaction;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'transactions', params.transaction.id), {
      status: 'sandbox_released',
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'tasks', params.task.id), {
      status: 'payment_released',
      paymentStatus: 'sandbox_released',
      updatedAt: serverTimestamp(),
    });
    await createNotification({
      recipientUid: params.transaction.payeeUid,
      title: 'Sandbox payout recorded',
      body: `PKR ${params.transaction.netPayoutPkr.toLocaleString('en-PK')} released in sandbox for "${params.task.title}".`,
      type: 'payment',
      taskId: params.task.id,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `transactions/${params.transaction.id}`);
  }
}

// 9. Reviews
export async function submitTaskReview(params: {
  task: TaskItem;
  reviewerUid: string;
  reviewerName: string;
  revieweeUid: string;
  reviewerRole: 'requester' | 'helper';
  overallRating: number;
  communicationRating: number;
  punctualityRating: number;
  qualityRating: number;
  comment?: string;
}): Promise<void> {
  const revId = makeId('rev');
  const review: ReviewItem = stripUndefined({
    id: revId,
    taskId: params.task.id,
    reviewerUid: params.reviewerUid,
    reviewerName: params.reviewerName.slice(0, 80),
    revieweeUid: params.revieweeUid,
    reviewerRole: params.reviewerRole,
    overallRating: Math.min(5, Math.max(1, Math.round(params.overallRating))),
    communicationRating: Math.min(5, Math.max(1, Math.round(params.communicationRating))),
    punctualityRating: Math.min(5, Math.max(1, Math.round(params.punctualityRating))),
    qualityRating: Math.min(5, Math.max(1, Math.round(params.qualityRating))),
    comment: params.comment?.trim().slice(0, BLUEPRINT_LIMITS.REVIEW_COMMENT_MAX),
    createdAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'reviews', revId), review);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reviews/${revId}`);
  }
}

// 10. Notifications
export async function createNotification(params: {
  recipientUid: string;
  title: string;
  body: string;
  type: AppNotification['type'];
  taskId?: string;
}): Promise<void> {
  if (!params.recipientUid || params.recipientUid.startsWith('demo_')) return;
  const id = makeId('ntf');
  try {
    await setDoc(
      doc(db, 'notifications', id),
      stripUndefined({
        id,
        recipientUid: params.recipientUid,
        title: params.title.slice(0, 120),
        body: params.body.slice(0, 300),
        type: params.type,
        taskId: params.taskId?.slice(0, 128),
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  } catch (err) {
    console.warn('Notification skipped:', err);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

// 11. Safety Reports & Disputes
export async function submitSafetyReport(params: {
  reporterUid: string;
  targetUid?: string;
  taskId?: string;
  category: SafetyReport['category'];
  reason: string;
  details: string;
}): Promise<string> {
  const id = makeId('rpt');
  try {
    await setDoc(
      doc(db, 'reports', id),
      stripUndefined({
        id,
        reporterUid: params.reporterUid,
        targetUid: params.targetUid?.slice(0, 128),
        taskId: params.taskId?.slice(0, 128),
        category: params.category,
        reason: params.reason.trim().slice(0, BLUEPRINT_LIMITS.REPORT_REASON_MAX),
        details: params.details.trim().slice(0, BLUEPRINT_LIMITS.REPORT_DETAILS_MAX),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${id}`);
  }
}

// 12. Admin Controls & Audit Logging
export async function logAdminAudit(params: {
  actorUid: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
}): Promise<void> {
  const id = makeId('aud');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorUid: params.actorUid,
      action: params.action.slice(0, 80),
      targetType: params.targetType.slice(0, 40),
      targetId: params.targetId.slice(0, 128),
      summary: params.summary.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `auditLogs/${id}`);
  }
}

export async function adminApproveCnic(
  adminUid: string,
  targetUid: string,
  approve: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid, 'private', 'info'), {
      cnicStatus: approve ? 'verified' : 'rejected',
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', targetUid), {
      verificationLevel: approve ? 'cnic_verified' : 'basic',
      updatedAt: serverTimestamp(),
    });
    await logAdminAudit({
      actorUid: adminUid,
      action: approve ? 'APPROVE_CNIC' : 'REJECT_CNIC',
      targetType: 'user',
      targetId: targetUid,
      summary: `${approve ? 'Approved' : 'Rejected'} CNIC verification for user ${targetUid}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function adminToggleUserSuspension(
  adminUid: string,
  targetUid: string,
  suspended: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      suspended,
      updatedAt: serverTimestamp(),
    });
    await logAdminAudit({
      actorUid: adminUid,
      action: suspended ? 'SUSPEND_USER' : 'REINSTATE_USER',
      targetType: 'user',
      targetId: targetUid,
      summary: `${suspended ? 'Suspended' : 'Reinstated'} account ${targetUid}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function adminUpdateReport(
  adminUid: string,
  reportId: string,
  status: SafetyReport['status'],
  adminNotes: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      adminNotes: adminNotes.slice(0, 500),
      updatedAt: serverTimestamp(),
    });
    await logAdminAudit({
      actorUid: adminUid,
      action: 'UPDATE_REPORT',
      targetType: 'report',
      targetId: reportId,
      summary: `Set report ${reportId} status to ${status}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function adminSeedLahoreSampleData(adminUid: string): Promise<void> {
  await ensureCanonicalUniversities();

  const sampleUsers: Omit<UserProfile, 'createdAt' | 'updatedAt'>[] = [
    {
      uid: 'demo_helper_bilal',
      displayName: 'Bilal Ahmed',
      bio: 'Verified Gulberg & Walton rider. Punctual with groceries, pharmacy pickups, and bill errands.',
      city: 'Lahore',
      area: 'Walton Road',
      role: 'user',
      accountMode: 'helper',
      verificationLevel: 'cnic_verified',
      ratingAvg: 4.9,
      ratingCount: 38,
      completedTasksCount: 42,
      helperAvailable: true,
      workingRadiusKm: 12,
      lat: 31.4735,
      lng: 74.3617,
      suspended: false,
    },
    {
      uid: 'demo_helper_zainab',
      displayName: 'Zainab Tariq',
      bio: 'PU New Campus MPhil student & verified female family companion for hospital/appointment escorts in Lahore.',
      city: 'Lahore',
      area: 'Model Town',
      role: 'user',
      accountMode: 'both',
      verificationLevel: 'cnic_verified',
      universityId: 'pu-lahore',
      universityName: 'PU New Campus',
      department: 'Department of Islamic Studies',
      ratingAvg: 5.0,
      ratingCount: 24,
      completedTasksCount: 27,
      helperAvailable: true,
      workingRadiusKm: 10,
      lat: 31.4836,
      lng: 74.3239,
      suspended: false,
    },
    {
      uid: 'demo_helper_hamza',
      displayName: 'Hamza Raza',
      bio: 'LUMS sophomore available between lectures for DHA & campus gate deliveries.',
      city: 'Lahore',
      area: 'DHA Phase 5',
      role: 'user',
      accountMode: 'helper',
      verificationLevel: 'student_verified',
      universityId: 'lums-lahore',
      universityName: 'LUMS',
      department: 'Suleman Dawood School of Business',
      ratingAvg: 4.8,
      ratingCount: 15,
      completedTasksCount: 18,
      helperAvailable: true,
      workingRadiusKm: 7,
      lat: 31.4622,
      lng: 74.4094,
      suspended: false,
    },
  ];

  for (const u of sampleUsers) {
    await setDoc(doc(db, 'users', u.uid), {
      ...u,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const sampleTasks: Omit<TaskItem, 'createdAt' | 'updatedAt'>[] = [
    {
      id: 'demo_tsk_walton_wapda',
      requesterUid: 'demo_requester_amina',
      requesterName: 'Amina Farooq (Demo)',
      requesterVerified: true,
      category: 'citywide',
      subCategory: 'Grocery Shopping & Delivery',
      title: 'Grocery pickup from Walton store to Wapda Town',
      description:
        'Need fresh vegetables, milk (2L), bread, and pantry items picked up near Walton Road and delivered to our home gate in Wapda Town.',
      status: 'open',
      pricingMode: 'fixed',
      proposedAmountPkr: 500,
      urgency: 'today',
      scheduledDate: '2026-12-01',
      scheduledTime: '17:30',
      estimatedDurationMin: 45,
      pickupArea: 'Walton Road',
      pickupLat: 31.4735,
      pickupLng: 74.3617,
      dropoffArea: 'Wapda Town',
      dropoffLat: 31.4317,
      dropoffLng: 74.2644,
      distanceKm: calculateHaversineKm(31.4735, 74.3617, 31.4317, 74.2644),
      specialInstructions: 'Call on arrival at Wapda Town main block gate.',
      paymentStatus: 'unpaid',
    },
    {
      id: 'demo_tsk_gulberg_med',
      requesterUid: 'demo_requester_salman',
      requesterName: 'Salman Malik (Demo)',
      requesterVerified: true,
      category: 'citywide',
      subCategory: 'Medicine & Pharmacy Pickup',
      title: 'Urgent pharmacy pickup in Gulberg III to Model Town',
      description:
        'Pick up prescribed diabetes test strips and blood pressure tablets from Main Boulevard Gulberg pharmacy and drop off in Model Town C-Block.',
      status: 'open',
      pricingMode: 'open_to_offers',
      proposedAmountPkr: 450,
      urgency: 'urgent',
      scheduledDate: '2026-12-01',
      scheduledTime: '15:00',
      estimatedDurationMin: 35,
      pickupArea: 'Gulberg III',
      pickupLat: 31.5102,
      pickupLng: 74.3441,
      dropoffArea: 'Model Town',
      dropoffLat: 31.4836,
      dropoffLng: 74.3239,
      distanceKm: calculateHaversineKm(31.5102, 74.3441, 31.4836, 74.3239),
      specialInstructions: 'Ask pharmacy for printed receipt.',
      paymentStatus: 'unpaid',
    },
    {
      id: 'demo_tsk_pu_gate2',
      requesterUid: 'demo_requester_ayesha',
      requesterName: 'Ayesha Khalid (Demo)',
      requesterVerified: true,
      category: 'university',
      subCategory: 'Parcel Pickup from Gate',
      title: 'Collect parcel from Gate 2 to Dept of Islamic Studies',
      description:
        'Currently in lecture; courier arrived at PU New Campus Gate 2. Please collect small book parcel and bring to Islamic Studies corridor.',
      status: 'open',
      pricingMode: 'fixed',
      proposedAmountPkr: 100,
      urgency: 'urgent',
      scheduledDate: '2026-12-01',
      scheduledTime: '13:15',
      estimatedDurationMin: 15,
      pickupArea: 'Gate 2 (Jhelum Block)',
      pickupLat: 31.4998,
      pickupLng: 74.3016,
      dropoffArea: 'Department of Islamic Studies',
      dropoffLat: 31.5012,
      dropoffLng: 74.3035,
      distanceKm: 0.3,
      universityId: 'pu-lahore',
      universityName: 'PU New Campus',
      department: 'Department of Islamic Studies',
      campusGate: 'Gate 2 (Jhelum Block)',
      specialInstructions: 'Courier has parcel code #PU-409.',
      paymentStatus: 'unpaid',
    },
    {
      id: 'demo_tsk_overseas_uk',
      requesterUid: 'demo_requester_tariq_uk',
      requesterName: 'Tariq Mahmood — London UK (Demo)',
      requesterVerified: true,
      category: 'overseas',
      subCategory: 'Doctor Appointment Escort',
      title: 'Accompany elderly parents to Hameed Latif OPD checkup',
      description:
        'Looking for a verified, respectful helper in Lahore to accompany my parents from Model Town to their scheduled morning eye checkup and back safely.',
      status: 'open',
      pricingMode: 'open_to_offers',
      proposedAmountPkr: 2500,
      urgency: 'today',
      scheduledDate: '2026-12-02',
      scheduledTime: '10:30',
      estimatedDurationMin: 150,
      pickupArea: 'Model Town',
      pickupLat: 31.4836,
      pickupLng: 74.3239,
      dropoffArea: 'Garden Town',
      dropoffLat: 31.5008,
      dropoffLng: 74.3247,
      distanceKm: calculateHaversineKm(31.4836, 74.3239, 31.5008, 74.3247),
      specialInstructions:
        'Please check in on arrival and share visit completion OTP with family once parents are back home.',
      medicalDisclaimerAck: true,
      paymentStatus: 'unpaid',
    },
  ];

  for (const t of sampleTasks) {
    await setDoc(doc(db, 'tasks', t.id), {
      ...t,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await logAdminAudit({
    actorUid: adminUid,
    action: 'SEED_SAMPLE_DATA',
    targetType: 'platform',
    targetId: 'lahore_demo',
    summary: 'Seeded canonical Lahore universities, demo helpers, and sample tasks',
  });
}
