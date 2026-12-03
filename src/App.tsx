import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import {
  ArrowRight,
  Bell,
  Briefcase,
  CheckCircle2,
  Clock,
  Compass,
  Globe2,
  GraduationCap,
  Home,
  Languages,
  Lock,
  MapPin,
  MessageSquare,
  Plus,
  ShieldCheck,
  Star,
  Tag,
  User as UserIcon,
  X,
  XCircle,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { CreateTaskModal } from './components/CreateTaskModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LahoreMap } from './components/LahoreMap';
import { OffersHub } from './components/OffersHub';
import { ProfileAndVerification } from './components/ProfileAndVerification';
import { SendOfferModal } from './components/SendOfferModal';
import { SplashAndOnboarding } from './components/SplashAndOnboarding';
import { TaskCard } from './components/TaskCard';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { TRANSLATIONS } from './constants/i18n';
import {
  CANONICAL_UNIVERSITIES,
  CATEGORY_VISUALS,
  HERO_COMMUNITY_IMAGE,
  LAHORE_AREAS,
  calculateHaversineKm,
  formatPkr,
} from './constants/lahoreData';
import {
  auth,
  db,
  formatFirebaseAuthError,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  acceptOfferAndLockTask,
  ensureCanonicalUniversities,
  ensureUserDocuments,
  formatRelativeTime,
  isTaskAvailableForOffers,
  markNotificationRead,
  rejectTaskOffer,
  subscribeAllPublicUsers,
  subscribeMyOffers,
  subscribeReceivedOffers,
  subscribeVisibleTasks,
  timestampToMs,
} from './services/firestoreService';
import {
  AppNotification,
  AppScreen,
  FamilyProfile,
  Language,
  PaymentTransaction,
  ReviewItem,
  TaskCategory,
  TaskItem,
  TaskOffer,
  University,
  UserPrivateInfo,
  UserProfile,
} from './types';

const PREVIEW_SAMPLE_TASKS: TaskItem[] = [
  {
    id: 'preview_walton_wapda',
    requesterUid: 'demo_requester_amina',
    requesterName: 'Amina Farooq (Demo)',
    requesterVerified: true,
    category: 'citywide',
    subCategory: 'Grocery Shopping & Delivery',
    title: 'Grocery pickup from Walton store to Wapda Town',
    description:
      'Collect fresh vegetables, 2L milk, and pantry essentials near Walton Road and deliver to Wapda Town main gate.',
    status: 'open',
    pricingMode: 'fixed',
    proposedAmountPkr: 500,
    urgency: 'today',
    pickupArea: 'Walton Road',
    pickupLat: 31.4735,
    pickupLng: 74.3617,
    dropoffArea: 'Wapda Town',
    dropoffLat: 31.4317,
    dropoffLng: 74.2644,
    distanceKm: 10.3,
  },
  {
    id: 'preview_pu_gate2',
    requesterUid: 'demo_requester_ayesha',
    requesterName: 'Ayesha Khalid (Demo)',
    requesterVerified: true,
    category: 'university',
    subCategory: 'Parcel Pickup from Gate',
    title: 'Collect parcel from Gate 2 to Dept of Islamic Studies',
    description:
      'Attending class at PU New Campus. Need a verified student to collect a courier parcel from Gate 2 and drop it at Islamic Studies.',
    status: 'open',
    pricingMode: 'fixed',
    proposedAmountPkr: 100,
    urgency: 'urgent',
    pickupArea: 'Gate 2 (Jhelum Block)',
    pickupLat: 31.4998,
    pickupLng: 74.3016,
    dropoffArea: 'Department of Islamic Studies',
    dropoffLat: 31.5012,
    dropoffLng: 74.3035,
    distanceKm: 0.3,
    universityId: 'pu-lahore',
    universityName: 'PU New Campus',
  },
  {
    id: 'preview_overseas_uk',
    requesterUid: 'demo_requester_tariq',
    requesterName: 'Tariq Mahmood — UK (Demo)',
    requesterVerified: true,
    category: 'overseas',
    subCategory: 'Doctor Appointment Escort',
    title: 'Accompany elderly parents to doctor appointment in Model Town',
    description:
      'Arranged from the UK: accompany parents from Model Town to their scheduled morning checkup and confirm safe drop-off via visit OTP.',
    status: 'open',
    pricingMode: 'open_to_offers',
    proposedAmountPkr: 2500,
    urgency: 'today',
    pickupArea: 'Model Town',
    pickupLat: 31.4836,
    pickupLng: 74.3239,
    dropoffArea: 'Garden Town',
    dropoffLat: 31.5008,
    dropoffLng: 74.3247,
    distanceKm: 1.9,
    medicalDisclaimerAck: true,
  },
];

const PREVIEW_HELPERS: UserProfile[] = [
  {
    uid: 'demo_helper_bilal',
    displayName: 'Bilal Ahmed (Demo)',
    bio: 'Walton & Gulberg errand specialist · 42 completed tasks',
    city: 'Lahore',
    area: 'Walton Road',
    role: 'user',
    verificationLevel: 'cnic_verified',
    ratingAvg: 4.9,
    ratingCount: 38,
    completedTasksCount: 42,
    helperAvailable: true,
  },
  {
    uid: 'demo_helper_zainab',
    displayName: 'Zainab Tariq (Demo)',
    bio: 'PU New Campus MPhil · Trusted family escort & campus helper',
    city: 'Lahore',
    area: 'Model Town',
    role: 'user',
    verificationLevel: 'cnic_verified',
    universityName: 'PU New Campus',
    ratingAvg: 5.0,
    ratingCount: 24,
    completedTasksCount: 27,
    helperAvailable: true,
  },
  {
    uid: 'demo_helper_hamza',
    displayName: 'Hamza Raza (Demo)',
    bio: 'LUMS student helper · DHA Phase 4 & 5 errands',
    city: 'Lahore',
    area: 'DHA Phase 5',
    role: 'user',
    verificationLevel: 'student_verified',
    universityName: 'LUMS',
    ratingAvg: 4.8,
    ratingCount: 15,
    completedTasksCount: 18,
    helperAvailable: true,
  },
];

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('splash');
  const [language, setLanguage] = useState<Language>('en');
  const [selectedArea, setSelectedArea] = useState<string>('Gulberg III');

  // Auth & Profile state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileBootstrapped, setProfileBootstrapped] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);

  // Live Firestore collections
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [universities, setUniversities] = useState<University[]>(
    CANONICAL_UNIVERSITIES as University[]
  );
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [helpers, setHelpers] = useState<UserProfile[]>([]);
  const [familyProfiles, setFamilyProfiles] = useState<FamilyProfile[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [receivedOffers, setReceivedOffers] = useState<TaskOffer[]>([]);
  const [myOffers, setMyOffers] = useState<TaskOffer[]>([]);

  // UI Overlays & Filters
  const [createOpen, setCreateOpen] = useState(false);
  const [createCategory, setCreateCategory] = useState<TaskCategory>('citywide');
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [sendOfferTask, setSendOfferTask] = useState<TaskItem | null>(null);
  const [dismissedUnseenOfferId, setDismissedUnseenOfferId] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [inspectedUserUid, setInspectedUserUid] = useState<string | null>(null);
  const [inspectedUserDoc, setInspectedUserDoc] = useState<UserProfile | null>(null);
  const [inspectedReviews, setInspectedReviews] = useState<ReviewItem[]>([]);
  const [myTasksOfferBusyId, setMyTasksOfferBusyId] = useState<string | null>(null);
  const [myTasksOfferMsg, setMyTasksOfferMsg] = useState<string | null>(null);

  // Explore & MyTasks filters
  const [exploreCat, setExploreCat] = useState<'all' | TaskCategory>('all');
  const [exploreSearch, setExploreSearch] = useState('');
  const [exploreUrgency, setExploreUrgency] = useState<'all' | 'urgent' | 'today' | 'flexible'>('all');
  const [exploreRadiusKm, setExploreRadiusKm] = useState<number>(50);
  const [myTasksTab, setMyTasksTab] = useState<'posted' | 'accepted'>('posted');

  const t = TRANSLATIONS[language];

  const runBootstrap = async (user: User) => {
    setBootstrapError(null);
    const { profile, privateInfo: priv } = await ensureUserDocuments({
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || 'Madadgaaar Member',
      photoURL: user.photoURL || undefined,
    });
    setUserProfile(profile);
    setPrivateInfo(priv);
    setSelectedArea(profile.area || 'Gulberg III');
    setProfileBootstrapped(true);
    void ensureCanonicalUniversities();
  };

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        try {
          await runBootstrap(user);
          setScreen((prev) =>
            prev === 'splash' || prev === 'onboarding' || prev === 'auth' ? 'home' : prev
          );
        } catch (err) {
          console.error('Failed bootstrapping user profile:', err);
          setBootstrapError(
            err instanceof Error ? err.message : 'Unable to finish account setup.'
          );
        }
      } else {
        setProfileBootstrapped(false);
        setBootstrapError(null);
        setUserProfile(null);
        setPrivateInfo(null);
        setTasks([]);
        setAllUsers([]);
        setHelpers([]);
        setFamilyProfiles([]);
        setNotifications([]);
        setTransactions([]);
        setReceivedOffers([]);
        setMyOffers([]);
      }
    });
    return () => unsub();
  }, []);

  // Firestore real-time listeners (authenticated & bootstrapped only)
  useEffect(() => {
    if (!authReady || !firebaseUser || !profileBootstrapped) return;
    const uid = firebaseUser.uid;

    const unsubMyProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubUsers = subscribeAllPublicUsers((list) => {
      setAllUsers(list);
      setHelpers(list.filter((u) => u.helperAvailable));
    });

    const unsubPriv = onSnapshot(
      doc(db, 'users', uid, 'private', 'info'),
      (snap) => {
        if (snap.exists()) {
          setPrivateInfo(snap.data() as UserPrivateInfo);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/private/info`)
    );

    const unsubFamily = onSnapshot(
      query(collection(db, 'users', uid, 'familyProfiles'), where('ownerUid', '==', uid)),
      (snap) => {
        setFamilyProfiles(snap.docs.map((d) => d.data() as FamilyProfile));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/familyProfiles`)
    );

    const unsubUnis = onSnapshot(
      query(collection(db, 'universities'), where('active', '==', true)),
      (snap) => {
        if (!snap.empty) {
          setUniversities(snap.docs.map((d) => d.data() as University));
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'universities')
    );

    setTasksLoading(true);
    const unsubTasks = subscribeVisibleTasks(uid, (list) => {
      setTasks(list);
      setTasksLoading(false);
    });

    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('recipientUid', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as AppNotification)
          .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
        setNotifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    // Split transaction queries to satisfy rule check cleanly
    let payerTxs: PaymentTransaction[] = [];
    let payeeTxs: PaymentTransaction[] = [];
    const mergeTxs = () => {
      const map = new Map<string, PaymentTransaction>();
      for (const tx of [...payerTxs, ...payeeTxs]) map.set(tx.id, tx);
      setTransactions(
        Array.from(map.values()).sort(
          (a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt)
        )
      );
    };

    const unsubPayerTx = onSnapshot(
      query(collection(db, 'transactions'), where('payerUid', '==', uid)),
      (snap) => {
        payerTxs = snap.docs.map((d) => d.data() as PaymentTransaction);
        mergeTxs();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
    );

    const unsubPayeeTx = onSnapshot(
      query(collection(db, 'transactions'), where('payeeUid', '==', uid)),
      (snap) => {
        payeeTxs = snap.docs.map((d) => d.data() as PaymentTransaction);
        mergeTxs();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
    );

    return () => {
      unsubMyProfile();
      unsubUsers();
      unsubPriv();
      unsubFamily();
      unsubUnis();
      unsubTasks();
      unsubNotifs();
      unsubPayerTx();
      unsubPayeeTx();
    };
  }, [authReady, firebaseUser?.uid, profileBootstrapped]);

  const myPostedTaskIdsKey = useMemo(() => {
    if (!firebaseUser) return '';
    return tasks
      .filter((t) => t.requesterUid === firebaseUser.uid && !t.requesterUid.startsWith('demo_'))
      .map((t) => t.id)
      .join(',');
  }, [tasks, firebaseUser?.uid]);

  const helperCandidateTaskIdsKey = useMemo(() => {
    if (!firebaseUser) return '';
    return tasks
      .filter(
        (t) =>
          t.requesterUid !== firebaseUser.uid &&
          !t.requesterUid.startsWith('demo_') &&
          t.status !== 'draft'
      )
      .map((t) => t.id)
      .join(',');
  }, [tasks, firebaseUser?.uid]);

  // Real-time offers subscriptions (Received Offers & My Submitted Offers)
  useEffect(() => {
    if (!authReady || !firebaseUser || !profileBootstrapped) return;
    const uid = firebaseUser.uid;
    const postedIds = myPostedTaskIdsKey ? myPostedTaskIdsKey.split(',') : [];
    const candidateIds = helperCandidateTaskIdsKey ? helperCandidateTaskIdsKey.split(',') : [];

    const unsubReceivedOffers = subscribeReceivedOffers(postedIds, setReceivedOffers);
    const unsubMyOffers = subscribeMyOffers(uid, candidateIds, setMyOffers);

    return () => {
      unsubReceivedOffers();
      unsubMyOffers();
    };
  }, [authReady, firebaseUser?.uid, profileBootstrapped, myPostedTaskIdsKey, helperCandidateTaskIdsKey]);

  // Inspected public user profile & reviews
  useEffect(() => {
    if (!inspectedUserUid || !firebaseUser) {
      setInspectedReviews([]);
      setInspectedUserDoc(null);
      return;
    }
    const unsubUser = onSnapshot(
      doc(db, 'users', inspectedUserUid),
      (snap) => {
        if (snap.exists()) {
          setInspectedUserDoc(snap.data() as UserProfile);
        }
      },
      () => {
        setInspectedUserDoc(null);
      }
    );
    const unsubReviews = onSnapshot(
      query(collection(db, 'reviews'), where('revieweeUid', '==', inspectedUserUid)),
      (snap) => {
        setInspectedReviews(snap.docs.map((d) => d.data() as ReviewItem));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reviews')
    );
    return () => {
      unsubUser();
      unsubReviews();
    };
  }, [inspectedUserUid, firebaseUser]);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        await runBootstrap(cred.user);
      }
      setScreen('home');
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setScreen('auth');
  };

  const selectedAreaCoords = useMemo(
    () => LAHORE_AREAS.find((a) => a.name === selectedArea) || LAHORE_AREAS[0],
    [selectedArea]
  );

  // Visible tasks: live Firestore when signed in, or preview showcase when browsing unauthenticated
  const sourceTasks = firebaseUser ? tasks : PREVIEW_SAMPLE_TASKS;
  const activeTask = useMemo(
    () => sourceTasks.find((t) => t.id === activeTaskId) || null,
    [sourceTasks, activeTaskId]
  );

  const usersById = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of allUsers) {
      map.set(u.uid, u);
    }
    if (userProfile) {
      map.set(userProfile.uid, userProfile);
    }
    return map;
  }, [allUsers, userProfile]);

  // University feed isolation: only show university tasks matching verified user's universityId (or admin)
  const visibleFeedTasks = useMemo(() => {
    return sourceTasks.filter((task) => {
      if (task.status === 'draft' && task.requesterUid !== userProfile?.uid) return false;
      if (task.category !== 'university') return true;
      if (!firebaseUser) return true; // Preview showcase card
      if (userProfile?.role === 'admin') return true;
      if (task.requesterUid === userProfile?.uid || task.selectedHelperUid === userProfile?.uid) {
        return true;
      }
      return (
        Boolean(userProfile?.universityId) &&
        task.universityId === userProfile?.universityId &&
        (userProfile?.verificationLevel === 'student_verified' ||
          userProfile?.verificationLevel === 'cnic_verified')
      );
    });
  }, [sourceTasks, firebaseUser, userProfile]);

  const activeBrowseTasks = useMemo(
    () => visibleFeedTasks.filter((task) => isTaskAvailableForOffers(task)),
    [visibleFeedTasks]
  );

  const availableTasksForOthers = useMemo(
    () =>
      activeBrowseTasks.filter(
        (task) =>
          task.requesterUid !== userProfile?.uid &&
          (!firebaseUser || !task.requesterUid.startsWith('demo_'))
      ),
    [activeBrowseTasks, userProfile?.uid, firebaseUser]
  );

  const filteredExploreTasks = useMemo(() => {
    return activeBrowseTasks.filter((task) => {
      if (exploreCat !== 'all' && task.category !== exploreCat) return false;
      if (exploreUrgency !== 'all' && task.urgency !== exploreUrgency) return false;
      if (
        exploreSearch.trim() &&
        !task.title.toLowerCase().includes(exploreSearch.toLowerCase()) &&
        !task.description.toLowerCase().includes(exploreSearch.toLowerCase()) &&
        !task.pickupArea.toLowerCase().includes(exploreSearch.toLowerCase()) &&
        !task.dropoffArea.toLowerCase().includes(exploreSearch.toLowerCase())
      ) {
        return false;
      }
      if (exploreRadiusKm < 50) {
        const dist = calculateHaversineKm(
          selectedAreaCoords.lat,
          selectedAreaCoords.lng,
          task.pickupLat,
          task.pickupLng
        );
        if (dist > 0 && dist > exploreRadiusKm) return false;
      }
      return true;
    });
  }, [activeBrowseTasks, exploreCat, exploreUrgency, exploreSearch, selectedAreaCoords, exploreRadiusKm]);

  const myPostedTasks = useMemo(
    () => tasks.filter((t) => t.requesterUid === userProfile?.uid),
    [tasks, userProfile?.uid]
  );
  const myAcceptedTasks = useMemo(
    () => tasks.filter((t) => t.selectedHelperUid === userProfile?.uid),
    [tasks, userProfile?.uid]
  );
  const messageTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.requesterUid === userProfile?.uid ||
          t.selectedHelperUid === userProfile?.uid ||
          t.status === 'offers_received' ||
          t.status === 'negotiating'
      ),
    [tasks, userProfile?.uid]
  );

  const myOfferByTaskId = useMemo(() => {
    const map = new Map<string, TaskOffer>();
    for (const offer of myOffers) {
      if (offer.status === 'withdrawn') continue;
      if (!map.has(offer.taskId)) {
        map.set(offer.taskId, offer);
      }
    }
    return map;
  }, [myOffers]);

  const receivedOfferCountByTaskId = useMemo(() => {
    const map = new Map<string, number>();
    for (const offer of receivedOffers) {
      if (offer.status === 'withdrawn') continue;
      map.set(offer.taskId, (map.get(offer.taskId) || 0) + 1);
    }
    return map;
  }, [receivedOffers]);

  const unseenOffers = useMemo(
    () =>
      receivedOffers.filter(
        (o) => o.seenByOwner === false && (o.status === 'pending' || o.status === 'countered')
      ),
    [receivedOffers]
  );

  const unseenOffersCount = unseenOffers.length;
  const latestUnseenOffer = unseenOffers[0] || null;

  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  const canOfferOnTask = (task: TaskItem) =>
    task.requesterUid !== userProfile?.uid &&
    isTaskAvailableForOffers(task);

  const openSendOfferModal = (task: TaskItem) => {
    if (!firebaseUser) {
      setScreen('auth');
      return;
    }
    setSendOfferTask(task);
  };

  const openPostTask = (cat: TaskCategory = 'citywide') => {
    if (!firebaseUser) {
      setScreen('auth');
      return;
    }
    setCreateCategory(cat);
    setCreateOpen(true);
  };

  if (screen === 'splash' || screen === 'onboarding' || screen === 'auth') {
    return (
      <ErrorBoundary>
        <SplashAndOnboarding
          mode={screen}
          language={language}
          onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'ur' : 'en'))}
          onContinueToOnboarding={() => setScreen('onboarding')}
          onContinueToAuth={() => setScreen('auth')}
          onGoogleSignIn={handleGoogleSignIn}
          onEnterPreview={() => setScreen('home')}
          authLoading={authLoading}
          authError={authError}
        />
      </ErrorBoundary>
    );
  }

  const displayHelpers = firebaseUser && helpers.length > 0 ? helpers : PREVIEW_HELPERS;
  const inspectedUser =
    inspectedUserDoc ||
    (inspectedUserUid ? usersById.get(inspectedUserUid) : undefined) ||
    displayHelpers.find((u) => u.uid === inspectedUserUid) ||
    (userProfile?.uid === inspectedUserUid ? userProfile : null);

  const isUniversityVerified =
    userProfile?.role === 'admin' ||
    userProfile?.verificationLevel === 'student_verified' ||
    userProfile?.verificationLevel === 'cnic_verified';

  const userUniversity =
    universities.find((u) => u.id === userProfile?.universityId) || universities[0];

  return (
    <ErrorBoundary>
      <div
        className={`min-h-screen bg-[#F8FAF9] text-[#111827] pb-20 md:pb-10 ${
          language === 'ur' ? 'font-urdu' : ''
        }`}
      >
        {/* Top Bar Contract: Zone 1 (Brand) — Zone 2 (Nav Links) — Zone 3 (Primary CTA) */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
            <button
              type="button"
              onClick={() => setScreen('home')}
              className="font-display text-xl font-extrabold tracking-tight text-[#0B5D4B] whitespace-nowrap shrink-0"
            >
              {t.brand}
            </button>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              {(
                [
                  { id: 'home', label: t.navHome },
                  { id: 'explore', label: t.navExplore },
                  { id: 'offers', label: t.navOffers, badge: unseenOffersCount },
                  { id: 'my_tasks', label: t.navMyTasks },
                  { id: 'messages', label: t.navMessages },
                  userProfile?.role === 'admin'
                    ? { id: 'admin', label: t.navAdmin }
                    : { id: 'profile', label: t.navProfile },
                ] as { id: AppScreen; label: string; badge?: number }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScreen(item.id)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                    screen === item.id
                      ? 'border-[#0B5D4B] text-[#0B5D4B] font-semibold'
                      : 'border-transparent hover:text-slate-900'
                  }`}
                >
                  <span>{item.label}</span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold leading-none tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </nav>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => openPostTask('citywide')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B5D4B] text-white text-xs sm:text-sm font-semibold hover:bg-[#094A3B] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                {t.postTask}
              </button>
            </div>
          </div>
        </header>

        {/* Contextual Workspace Utility Bar */}
        <div className="border-b border-slate-200 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-slate-600">
              <span className="font-medium text-slate-900">
                {userProfile
                  ? `Assalam-o-Alaikum, ${userProfile.displayName.split(' ')[0]}`
                  : firebaseUser
                    ? `Assalam-o-Alaikum, ${(firebaseUser.displayName || 'Member').split(' ')[0]}`
                    : 'Lahore Public Marketplace Preview'}
              </span>
              <span aria-hidden="true">·</span>
              <label className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#0B5D4B]" />
                <select
                  aria-label="Select Lahore Area"
                  value={selectedArea}
                  onChange={(e) => setSelectedArea(e.target.value)}
                  className="bg-transparent font-medium text-slate-800 focus:outline-none cursor-pointer"
                >
                  {LAHORE_AREAS.map((a) => (
                    <option key={a.id} value={a.name}>
                      {a.name}, Lahore
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setLanguage((l) => (l === 'en' ? 'ur' : 'en'))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 text-slate-700 font-medium"
              >
                <Languages className="w-3.5 h-3.5" />
                {language === 'en' ? 'اردو' : 'English'}
              </button>

              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label="Notifications"
                className="relative inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 text-slate-700 font-medium"
              >
                <Bell className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Alerts</span>
                {unreadNotifCount > 0 && (
                  <span className="font-mono-tabular text-[11px] font-bold text-amber-700">
                    ({unreadNotifCount})
                  </span>
                )}
              </button>

              {firebaseUser ? (
                <button
                  type="button"
                  onClick={() => setScreen('profile')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 text-slate-800 font-medium"
                >
                  <UserIcon className="w-3.5 h-3.5 text-[#0B5D4B]" />
                  <span>{userProfile ? 'Account' : 'Setting up...'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setScreen('auth')}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold hover:bg-slate-800"
                >
                  Sign In
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Main Viewport */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-12">
          {firebaseUser && bootstrapError && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3 text-xs text-red-800">
              <span>Account profile sync failed: {bootstrapError}</span>
              <button
                type="button"
                onClick={() => void runBootstrap(firebaseUser)}
                className="px-3 py-1.5 rounded-lg bg-red-700 text-white font-semibold hover:bg-red-800"
              >
                Retry Profile Sync
              </button>
            </div>
          )}
          {firebaseUser &&
            latestUnseenOffer &&
            screen !== 'offers' &&
            dismissedUnseenOfferId !== latestUnseenOffer.id && (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Bell className="w-4 h-4 text-amber-700 shrink-0" />
                  <span className="truncate">
                    <strong>
                      {unseenOffersCount === 1
                        ? `New offer from ${latestUnseenOffer.helperName}`
                        : `${unseenOffersCount} new offers received`}
                    </strong>{' '}
                    — {formatPkr(latestUnseenOffer.counterAmountPkr || latestUnseenOffer.amountPkr)}
                    {latestUnseenOffer.taskTitle ? ` for "${latestUnseenOffer.taskTitle}"` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setScreen('offers')}
                    className="px-3.5 py-1.5 rounded-lg bg-[#0B5D4B] text-white font-semibold hover:bg-[#094A3B]"
                  >
                    View Offers
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedUnseenOfferId(latestUnseenOffer.id)}
                    aria-label="Dismiss offer notification"
                    className="p-1.5 rounded-lg text-amber-800 hover:bg-amber-100"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          {screen === 'home' && (
            <>
              {/* Hero Split Banner */}
              <section className="grid lg:grid-cols-12 gap-8 items-stretch bg-white border border-slate-200 rounded-3xl overflow-hidden">
                <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center space-y-5">
                  <p className="text-xs font-semibold text-[#0B5D4B]">
                    {t.tagline} · Lahore, Pakistan
                  </p>
                  <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight text-balance leading-[1.12]">
                    {t.heroTitle}
                  </h1>
                  <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                    {t.heroSubtitle}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => openPostTask('citywide')}
                      className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#0B5D4B] text-white text-sm font-semibold hover:bg-[#094A3B] transition-colors"
                    >
                      {t.postTask}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('explore')}
                      className="px-5 py-3.5 rounded-xl border border-slate-200 text-slate-800 text-sm font-semibold hover:bg-slate-50 transition-colors"
                    >
                      Browse Open Tasks
                    </button>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span>CNIC & Campus ID verification</span>
                    <span aria-hidden="true">·</span>
                    <span>PKR transparent offers</span>
                    <span aria-hidden="true">·</span>
                    <span>Real-time task chat</span>
                  </div>
                </div>

                <div className="lg:col-span-6 min-h-[260px]">
                  <img
                    src={HERO_COMMUNITY_IMAGE}
                    alt="Verified helper handing grocery bag at a Lahore home gate"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </section>

              {/* Three Prominent Category Cards */}
              <section className="space-y-5">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900">Three Ways Madadgaaar Helps</h2>
                    <p className="text-sm text-slate-600 mt-1">
                      Purpose-built workflows for Lahore neighborhoods, university campuses, and overseas families
                    </p>
                  </div>
                </div>

                <div className="grid md:grid-cols-3 gap-6">
                  {(
                    [
                      {
                        key: 'citywide',
                        screen: 'category_citywide',
                        title: language === 'ur' ? CATEGORY_VISUALS.citywide.labelUr : 'CITYWIDE',
                        desc:
                          language === 'ur'
                            ? CATEGORY_VISUALS.citywide.subtitleUr
                            : CATEGORY_VISUALS.citywide.subtitle,
                        meta: 'Walton · Gulberg · Wapda Town · DHA',
                      },
                      {
                        key: 'university',
                        screen: 'category_university',
                        title: language === 'ur' ? CATEGORY_VISUALS.university.labelUr : 'UNIVERSITY',
                        desc:
                          language === 'ur'
                            ? CATEGORY_VISUALS.university.subtitleUr
                            : CATEGORY_VISUALS.university.subtitle,
                        meta: 'PU · LUMS · UET · FAST · COMSATS',
                      },
                      {
                        key: 'overseas',
                        screen: 'category_overseas',
                        title: language === 'ur' ? CATEGORY_VISUALS.overseas.labelUr : 'OVERSEAS',
                        desc:
                          language === 'ur'
                            ? CATEGORY_VISUALS.overseas.subtitleUr
                            : CATEGORY_VISUALS.overseas.subtitle,
                        meta: 'Check-in OTP · Private Family Profiles',
                      },
                    ] as {
                      key: TaskCategory;
                      screen: AppScreen;
                      title: string;
                      desc: string;
                      meta: string;
                    }[]
                  ).map((cat) => {
                    const visual = CATEGORY_VISUALS[cat.key];
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setScreen(cat.screen)}
                        className="group text-left bg-white border border-slate-200 hover:border-[#0B5D4B]/50 rounded-3xl overflow-hidden flex flex-col transition-colors"
                      >
                        <div className={`aspect-[4/3] w-full bg-gradient-to-br ${visual.fallbackBg} overflow-hidden`}>
                          <img
                            src={visual.image}
                            alt={cat.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                          />
                        </div>
                        <div className="p-6 space-y-2 flex-1 flex flex-col justify-between">
                          <div className="space-y-1.5">
                            <div className="text-xs font-bold tracking-wider text-[#0B5D4B]">
                              {cat.title}
                            </div>
                            <h3 className="text-lg font-bold text-slate-900">{cat.desc}</h3>
                            <p className="text-xs text-slate-500">{cat.meta}</p>
                          </div>
                          <div className="pt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B5D4B]">
                            Explore {cat.key} tasks <ArrowRight className="w-3.5 h-3.5" />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Interactive Lahore Map + Nearby Tasks */}
              <section className="grid lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-slate-900">{t.nearbyTasks}</h2>
                    <button
                      type="button"
                      onClick={() => setScreen('explore')}
                      className="text-xs font-semibold text-[#0B5D4B] hover:underline"
                    >
                      View all tasks
                    </button>
                  </div>
                  <LahoreMap
                    selectedAreaName={selectedArea}
                    workingRadiusKm={userProfile?.workingRadiusKm || 8}
                    tasks={activeBrowseTasks}
                    universities={universities}
                    onSelectArea={(a) => setSelectedArea(a.name)}
                    onSelectTask={(task) => setActiveTaskId(task.id)}
                  />
                </div>

                <div className="lg:col-span-5 space-y-4">
                  <h2 className="text-xl font-bold text-slate-900">{t.recentTasks}</h2>
                  {tasksLoading ? (
                    <div className="p-6 bg-white border border-slate-200 rounded-2xl text-sm text-slate-500">
                      Loading Lahore tasks...
                    </div>
                  ) : activeBrowseTasks.length === 0 ? (
                    <div className="p-6 bg-white border border-slate-200 rounded-2xl space-y-3 text-sm text-slate-600">
                      <p>No active open tasks posted yet. Be the first to post an errand in Lahore.</p>
                      <button
                        type="button"
                        onClick={() => openPostTask('citywide')}
                        className="px-4 py-2 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold"
                      >
                        Post First Task
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {activeBrowseTasks.slice(0, 3).map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          onOpen={(tk) => setActiveTaskId(tk.id)}
                          canSendOffer={canOfferOnTask(task)}
                          existingOffer={myOfferByTaskId.get(task.id)}
                          requesterProfile={usersById.get(task.requesterUid)}
                          onOpenRequesterProfile={(uid) => setInspectedUserUid(uid)}
                          onSendOffer={openSendOfferModal}
                          distanceFromUserKm={calculateHaversineKm(
                            selectedAreaCoords.lat,
                            selectedAreaCoords.lng,
                            task.pickupLat,
                            task.pickupLng
                          )}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Trusted Helpers */}
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold text-slate-900">{t.trustedHelpers}</h2>
                  <button
                    type="button"
                    onClick={() => setScreen('verification')}
                    className="text-xs font-semibold text-[#0B5D4B] hover:underline"
                  >
                    Get Verified as a Helper
                  </button>
                </div>
                <div className="grid sm:grid-cols-3 gap-4">
                  {displayHelpers.slice(0, 3).map((h) => (
                    <button
                      key={h.uid}
                      type="button"
                      onClick={() => setInspectedUserUid(h.uid)}
                      className="text-left bg-white border border-slate-200 hover:border-[#0B5D4B]/45 rounded-2xl p-5 space-y-2 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">{h.displayName}</span>
                        <span className="text-xs font-mono-tabular font-semibold text-amber-700">
                          ★ {(h.ratingAvg ?? 5).toFixed(1)}
                        </span>
                      </div>
                      <div className="text-xs text-[#0B5D4B] font-medium">
                        {h.area}, Lahore · {h.verificationLevel.replace('_', ' ')}
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">{h.bio}</p>
                    </button>
                  ))}
                </div>
              </section>

              {/* How Madadgaaar Works */}
              <section className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-6">
                <h2 className="text-xl font-bold text-slate-900">{t.howItWorks}</h2>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {[
                    {
                      num: '01.',
                      title: 'Post Your Task',
                      body: 'Choose Citywide, University, or Overseas, set your PKR budget, and keep exact street addresses private.',
                    },
                    {
                      num: '02.',
                      title: 'Receive & Compare Offers',
                      body: 'Review offers from nearby verified helpers, check ratings, and negotiate directly in task chat.',
                    },
                    {
                      num: '03.',
                      title: 'Select & Track Safely',
                      body: 'Lock one helper, unlock private drop-off details, and follow check-ins or visit completion OTPs.',
                    },
                    {
                      num: '04.',
                      title: 'Confirm & Rate',
                      body: 'Confirm completion, settle via sandbox PKR adapters, and leave mutual 5-star reviews.',
                    },
                  ].map((step) => (
                    <div key={step.num} className="space-y-2">
                      <div className="font-mono-tabular text-sm font-bold text-[#0B5D4B]">
                        {step.num}
                      </div>
                      <h3 className="text-base font-semibold text-slate-900">{step.title}</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">{step.body}</p>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {/* Category 1: Citywide Lahore */}
          {screen === 'category_citywide' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="text-xs font-bold text-[#0B5D4B]">CATEGORY 1 · CITYWIDE LAHORE</div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
                    Everyday Tasks Across Lahore
                  </h1>
                  <p className="text-sm text-slate-600">
                    Grocery runs from Walton to Wapda Town, urgent medicine pickups in Gulberg, parcel deliveries, and home errands.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openPostTask('citywide')}
                  className="px-5 py-3 rounded-xl bg-[#0B5D4B] text-white text-sm font-semibold hover:bg-[#094A3B]"
                >
                  Post Citywide Task
                </button>
              </div>

              <LahoreMap
                selectedAreaName={selectedArea}
                workingRadiusKm={exploreRadiusKm}
                tasks={activeBrowseTasks.filter((tk) => tk.category === 'citywide')}
                onSelectArea={(a) => setSelectedArea(a.name)}
                onSelectTask={(tk) => setActiveTaskId(tk.id)}
              />

              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {activeBrowseTasks
                  .filter((tk) => tk.category === 'citywide')
                  .map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onOpen={(tk) => setActiveTaskId(tk.id)}
                      canSendOffer={canOfferOnTask(task)}
                      existingOffer={myOfferByTaskId.get(task.id)}
                      requesterProfile={usersById.get(task.requesterUid)}
                      onOpenRequesterProfile={(uid) => setInspectedUserUid(uid)}
                      onSendOffer={openSendOfferModal}
                      distanceFromUserKm={calculateHaversineKm(
                        selectedAreaCoords.lat,
                        selectedAreaCoords.lng,
                        task.pickupLat,
                        task.pickupLng
                      )}
                    />
                  ))}
              </div>
            </div>
          )}

          {/* Category 2: University Campus */}
          {screen === 'category_university' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="text-xs font-bold text-[#0F4C81]">CATEGORY 2 · UNIVERSITY CAMPUS</div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
                    Verified Campus Assistance
                  </h1>
                  <p className="text-sm text-slate-600">
                    Gate parcel pickups, cafeteria runs, library books, and department deliveries restricted strictly to verified students of each campus.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openPostTask('university')}
                  className="px-5 py-3 rounded-xl bg-[#0F4C81] text-white text-sm font-semibold hover:bg-[#0D3F6B]"
                >
                  Post Campus Task
                </button>
              </div>

              {firebaseUser && !isUniversityVerified ? (
                <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
                  <Lock className="w-8 h-8 text-[#0F4C81] mx-auto" />
                  <h2 className="text-xl font-bold text-slate-900">
                    Verify Your University to Access Your Private Campus Feed
                  </h2>
                  <p className="text-sm text-slate-600 max-w-lg mx-auto">
                    Students cannot view or post to another university&apos;s private task feed. Link your `.edu.pk` email and Student ID to unlock campus errands.
                  </p>
                  <button
                    type="button"
                    onClick={() => setScreen('verification')}
                    className="px-6 py-3 rounded-xl bg-[#0F4C81] text-white text-sm font-semibold"
                  >
                    Complete Campus Verification
                  </button>
                </div>
              ) : (
                <>
                  <LahoreMap
                    universities={universities}
                    focusedUniversity={userUniversity}
                    tasks={activeBrowseTasks.filter((tk) => tk.category === 'university')}
                    onSelectTask={(tk) => setActiveTaskId(tk.id)}
                  />
                  <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {activeBrowseTasks
                      .filter((tk) => tk.category === 'university')
                      .map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          onOpen={(tk) => setActiveTaskId(tk.id)}
                          canSendOffer={canOfferOnTask(task)}
                          existingOffer={myOfferByTaskId.get(task.id)}
                          requesterProfile={usersById.get(task.requesterUid)}
                          onOpenRequesterProfile={(uid) => setInspectedUserUid(uid)}
                          onSendOffer={openSendOfferModal}
                        />
                      ))}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Category 3: Overseas Family Assistance */}
          {screen === 'category_overseas' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="text-xs font-bold text-amber-800">
                    CATEGORY 3 · OVERSEAS FAMILY ASSISTANCE IN LAHORE
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
                    Trusted Care & Errands for Loved Ones in Lahore
                  </h1>
                  <p className="text-sm text-slate-600">
                    Arrange doctor appointment accompaniment, welfare check-ins, and grocery/medicine pickups for parents in Lahore with CNIC-verified helpers, private address locks, and visit completion OTPs.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setScreen('privacy')}
                    className="px-4 py-3 rounded-xl border border-slate-200 text-slate-800 text-xs sm:text-sm font-semibold hover:bg-slate-50"
                  >
                    Manage Family Profiles ({familyProfiles.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => openPostTask('overseas')}
                    className="px-5 py-3 rounded-xl bg-amber-700 text-white text-xs sm:text-sm font-semibold hover:bg-amber-800"
                  >
                    Post Family Task
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                Safety Notice: {t.medicalBoundary}
              </div>

              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {activeBrowseTasks
                  .filter((tk) => tk.category === 'overseas')
                  .map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onOpen={(tk) => setActiveTaskId(tk.id)}
                      canSendOffer={canOfferOnTask(task)}
                      existingOffer={myOfferByTaskId.get(task.id)}
                      requesterProfile={usersById.get(task.requesterUid)}
                      onOpenRequesterProfile={(uid) => setInspectedUserUid(uid)}
                      onSendOffer={openSendOfferModal}
                    />
                  ))}
              </div>
            </div>
          )}

          {/* Explore / Task Feed */}
          {screen === 'explore' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="text-xl font-bold text-slate-900">Explore Lahore Tasks</h1>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Browse open tasks from other members and send your offer directly.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {firebaseUser && (
                      <button
                        type="button"
                        onClick={() => setScreen('offers')}
                        className="text-xs font-semibold text-[#0B5D4B] hover:underline"
                      >
                        My Offers ({myOffers.length}) →
                      </button>
                    )}
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                      {(['all', 'citywide', 'university', 'overseas'] as const).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setExploreCat(c)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                            exploreCat === c ? 'bg-white text-[#0B5D4B] shadow-sm' : 'text-slate-600'
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={exploreSearch}
                    onChange={(e) => setExploreSearch(e.target.value)}
                    placeholder="Search task title or Lahore area..."
                    className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                  <select
                    value={exploreUrgency}
                    onChange={(e) => setExploreUrgency(e.target.value as typeof exploreUrgency)}
                    className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm bg-white"
                  >
                    <option value="all">All Urgencies</option>
                    <option value="urgent">Urgent Only</option>
                    <option value="today">Today</option>
                    <option value="flexible">Flexible</option>
                  </select>
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-700">
                    <span>
                      {exploreRadiusKm >= 50 ? 'All Lahore' : `Within ${exploreRadiusKm} km`}
                    </span>
                    <input
                      type="range"
                      min={2}
                      max={50}
                      value={exploreRadiusKm}
                      onChange={(e) => setExploreRadiusKm(Number(e.target.value))}
                      className="accent-[#0B5D4B]"
                    />
                  </label>
                </div>
              </div>

              {filteredExploreTasks.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3 text-sm text-slate-500">
                  <p>No active tasks match your current filters around {selectedArea}.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setExploreCat('all');
                      setExploreSearch('');
                      setExploreUrgency('all');
                      setExploreRadiusKm(50);
                    }}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredExploreTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onOpen={(tk) => setActiveTaskId(tk.id)}
                      canSendOffer={canOfferOnTask(task)}
                      existingOffer={myOfferByTaskId.get(task.id)}
                      requesterProfile={usersById.get(task.requesterUid)}
                      onOpenRequesterProfile={(uid) => setInspectedUserUid(uid)}
                      onSendOffer={openSendOfferModal}
                      distanceFromUserKm={calculateHaversineKm(
                        selectedAreaCoords.lat,
                        selectedAreaCoords.lng,
                        task.pickupLat,
                        task.pickupLng
                      )}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Offers Hub: Available Tasks, Received Offers, My Offers, My Posted Tasks */}
          {screen === 'offers' && (
            <OffersHub
              userProfile={userProfile}
              tasks={tasks}
              availableTasks={availableTasksForOthers}
              usersById={usersById}
              receivedOffers={receivedOffers}
              myOffers={myOffers}
              myOfferByTaskId={myOfferByTaskId}
              onRequireSignIn={() => setScreen('auth')}
              onOpenTask={(id) => setActiveTaskId(id)}
              onSendOffer={openSendOfferModal}
              onOpenUserProfile={(uid) => setInspectedUserUid(uid)}
              onBrowseTasks={() => setScreen('explore')}
              onPostTask={() => openPostTask('citywide')}
            />
          )}

          {/* My Posted & Accepted Tasks */}
          {screen === 'my_tasks' && (
            <div className="space-y-6">
              {!firebaseUser ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
                  <h2 className="text-lg font-bold text-slate-900">Sign in to track your tasks</h2>
                  <button
                    type="button"
                    onClick={() => setScreen('auth')}
                    className="px-5 py-2.5 rounded-xl bg-[#0B5D4B] text-white text-sm font-semibold"
                  >
                    Continue with Google
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setMyTasksTab('posted')}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold ${
                          myTasksTab === 'posted'
                            ? 'bg-white text-[#0B5D4B] shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        My Posted Tasks ({myPostedTasks.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setMyTasksTab('accepted')}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold ${
                          myTasksTab === 'accepted'
                            ? 'bg-white text-[#0B5D4B] shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        My Accepted Tasks ({myAcceptedTasks.length})
                      </button>
                    </div>
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => setScreen('offers')}
                        className="text-xs font-semibold text-[#0B5D4B] hover:underline"
                      >
                        Offers Hub ({unseenOffersCount > 0 ? `${unseenOffersCount} new` : `${receivedOffers.length}`})
                      </button>
                      <button
                        type="button"
                        onClick={() => setScreen('earnings')}
                        className="text-xs font-semibold text-[#0B5D4B] hover:underline"
                      >
                        Earnings Dashboard
                      </button>
                    </div>
                  </div>

                  <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {(myTasksTab === 'posted' ? myPostedTasks : myAcceptedTasks).map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        offerCount={
                          myTasksTab === 'posted'
                            ? receivedOfferCountByTaskId.get(task.id) || 0
                            : undefined
                        }
                        requesterProfile={usersById.get(task.requesterUid)}
                        onOpenRequesterProfile={(uid) => setInspectedUserUid(uid)}
                        onOpen={(tk) => setActiveTaskId(tk.id)}
                      />
                    ))}
                  </div>

                  {(myTasksTab === 'posted' ? myPostedTasks : myAcceptedTasks).length === 0 && (
                    <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
                      {myTasksTab === 'posted'
                        ? 'You have not posted any tasks yet.'
                        : 'You have not been selected for a task yet. Browse Explore to place offers.'}
                    </div>
                  )}

                  {myTasksTab === 'posted' && myPostedTasks.length > 0 && (
                    <section className="space-y-4 pt-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-lg font-bold text-slate-900">
                            Received Offers on Your Posted Tasks ({receivedOffers.length})
                          </h2>
                          <p className="text-xs text-slate-500">
                            Review helper bids, inspect profiles, and accept or reject offers directly.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setScreen('offers')}
                          className="text-xs font-semibold text-[#0B5D4B] hover:underline"
                        >
                          Compare All in Offers Hub →
                        </button>
                      </div>

                      {myTasksOfferMsg && (
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                          {myTasksOfferMsg}
                        </div>
                      )}

                      {receivedOffers.length === 0 ? (
                        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
                          No offers received on your posted tasks yet. Helpers can now see your active tasks in Offers & Explore and send bids in real time.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {receivedOffers.map((offer) => {
                            const parentTask = tasks.find((tk) => tk.id === offer.taskId);
                            const canAct =
                              Boolean(parentTask) &&
                              !parentTask?.selectedHelperUid &&
                              (offer.status === 'pending' || offer.status === 'countered');
                            const helperProfile = usersById.get(offer.helperUid);

                            return (
                              <div
                                key={offer.id}
                                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => setActiveTaskId(offer.taskId)}
                                    className="font-semibold text-[#0B5D4B] hover:underline text-left"
                                  >
                                    Task: {parentTask?.title || offer.taskTitle || 'Posted Task'}
                                  </button>
                                  <span className="capitalize font-semibold text-slate-700">
                                    Offer: {offer.status}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-start justify-between gap-4">
                                  <div className="flex items-start gap-3 min-w-0">
                                    {(offer.helperPhotoURL || helperProfile?.photoURL) ? (
                                      <img
                                        src={offer.helperPhotoURL || helperProfile?.photoURL}
                                        alt={offer.helperName}
                                        referrerPolicy="no-referrer"
                                        className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                                      />
                                    ) : (
                                      <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B5D4B] flex items-center justify-center font-bold text-xs shrink-0">
                                        {offer.helperName.slice(0, 1).toUpperCase()}
                                      </div>
                                    )}
                                    <div className="space-y-1 min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setInspectedUserUid(offer.helperUid)}
                                          className="text-sm font-bold text-slate-900 hover:text-[#0B5D4B] underline"
                                        >
                                          {offer.helperName}
                                        </button>
                                        {offer.helperVerified && (
                                          <ShieldCheck className="w-3.5 h-3.5 text-[#0B5D4B]" />
                                        )}
                                        <span className="inline-flex items-center gap-0.5 text-xs text-amber-700 font-semibold tabular-nums">
                                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                                          {(offer.helperRating ?? 5).toFixed(1)}
                                        </span>
                                      </div>
                                      {offer.message && (
                                        <p className="text-xs text-slate-700">&ldquo;{offer.message}&rdquo;</p>
                                      )}
                                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                                        {offer.expectedCompletionTime && (
                                          <span className="inline-flex items-center gap-1">
                                            <Clock className="w-3 h-3" />
                                            {offer.expectedCompletionTime}
                                          </span>
                                        )}
                                        <span>Submitted {formatRelativeTime(offer.createdAt)}</span>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0">
                                    <div className="text-base font-bold text-slate-900 font-mono-tabular">
                                      {formatPkr(offer.counterAmountPkr || offer.amountPkr)}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                                  <div className="flex flex-wrap items-center gap-2">
                                    {canAct && parentTask && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={myTasksOfferBusyId === offer.id}
                                          onClick={async () => {
                                            setMyTasksOfferBusyId(offer.id);
                                            setMyTasksOfferMsg(null);
                                            try {
                                              await acceptOfferAndLockTask({
                                                task: parentTask,
                                                offer,
                                                allOffers: receivedOffers.filter((o) => o.taskId === parentTask.id),
                                              });
                                              setMyTasksOfferMsg(
                                                `Accepted ${offer.helperName}'s offer for "${parentTask.title}".`
                                              );
                                            } catch (err) {
                                              setMyTasksOfferMsg(
                                                err instanceof Error ? err.message : 'Unable to accept offer.'
                                              );
                                            } finally {
                                              setMyTasksOfferBusyId(null);
                                            }
                                          }}
                                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold hover:bg-[#094A3B] disabled:opacity-60"
                                        >
                                          <CheckCircle2 className="w-3.5 h-3.5" />
                                          Accept Offer
                                        </button>
                                        <button
                                          type="button"
                                          disabled={myTasksOfferBusyId === offer.id}
                                          onClick={async () => {
                                            setMyTasksOfferBusyId(offer.id);
                                            setMyTasksOfferMsg(null);
                                            try {
                                              await rejectTaskOffer({
                                                taskTitle: parentTask.title,
                                                offer,
                                              });
                                              setMyTasksOfferMsg(
                                                `Rejected ${offer.helperName}'s offer.`
                                              );
                                            } catch (err) {
                                              setMyTasksOfferMsg(
                                                err instanceof Error ? err.message : 'Unable to reject offer.'
                                              );
                                            } finally {
                                              setMyTasksOfferBusyId(null);
                                            }
                                          }}
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 disabled:opacity-60"
                                        >
                                          <XCircle className="w-3.5 h-3.5" />
                                          Reject
                                        </button>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setInspectedUserUid(offer.helperUid)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50"
                                    >
                                      <UserIcon className="w-3.5 h-3.5" />
                                      View Profile
                                    </button>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => setActiveTaskId(offer.taskId)}
                                    className="text-xs font-semibold text-[#0B5D4B] hover:underline"
                                  >
                                    Open Task & Chat →
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  )}
                </>
              )}
            </div>
          )}

          {/* Real-Time Messages Inbox */}
          {screen === 'messages' && (
            <div className="space-y-4">
              <h1 className="text-xl font-bold text-slate-900">Task Negotiations & Messages</h1>
              {!firebaseUser ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
                  <p className="text-sm text-slate-600">Sign in to view task-scoped real-time conversations.</p>
                  <button
                    type="button"
                    onClick={() => setScreen('auth')}
                    className="px-5 py-2.5 rounded-xl bg-[#0B5D4B] text-white text-sm font-semibold"
                  >
                    Sign In
                  </button>
                </div>
              ) : messageTasks.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
                  No active task conversations yet. Open any task to place an offer or message a participant.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
                  {messageTasks.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => setActiveTaskId(task.id)}
                      className="w-full text-left p-4 hover:bg-slate-50 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {task.title}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {task.pickupArea} → {task.dropoffArea} · {task.status.replace('_', ' ')}
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-[#0B5D4B] shrink-0">
                        Open Chat →
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Profile / Verification / Earnings / Safety / Settings / Privacy */}
          {(screen === 'profile' ||
            screen === 'verification' ||
            screen === 'earnings' ||
            screen === 'safety' ||
            screen === 'settings' ||
            screen === 'privacy') && (
            <ProfileAndVerification
              section={screen}
              userProfile={userProfile}
              privateInfo={privateInfo}
              universities={universities}
              familyProfiles={familyProfiles}
              transactions={transactions}
              myTasks={[...myPostedTasks, ...myAcceptedTasks]}
              language={language}
              onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'ur' : 'en'))}
              onSignOut={handleSignOut}
              onRequireSignIn={() => setScreen('auth')}
              onSelectSection={(sec) => setScreen(sec)}
            />
          )}

          {/* Admin Console */}
          {screen === 'admin' && userProfile && (
            <AdminDashboard
              adminProfile={userProfile}
              tasks={tasks}
              universities={universities}
            />
          )}
        </main>

        {/* Quiet Footer */}
        <footer className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-6 border-t border-slate-200 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-4">
          <span>Madadgaaar · Someone Needs Help. Someone Can Help.</span>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => setScreen('safety')} className="hover:text-slate-900">
              Safety & Support
            </button>
            <button type="button" onClick={() => setScreen('privacy')} className="hover:text-slate-900">
              Privacy & Family Profiles
            </button>
            <button type="button" onClick={() => setScreen('verification')} className="hover:text-slate-900">
              Verification
            </button>
          </div>
        </footer>

        {/* Mobile Bottom Tab Bar (Fixed, compact <= 15% height budget) */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-6 h-14">
          {(
            [
              { id: 'home', label: 'Home', icon: Home },
              { id: 'explore', label: 'Explore', icon: Compass },
              { id: 'offers', label: 'Offers', icon: Tag, badge: unseenOffersCount },
              { id: 'my_tasks', label: 'My Tasks', icon: Briefcase },
              { id: 'messages', label: 'Messages', icon: MessageSquare },
              { id: 'profile', label: 'Profile', icon: UserIcon },
            ] as {
              id: AppScreen;
              label: string;
              icon: React.ComponentType<{ className?: string }>;
              badge?: number;
            }[]
          ).map((item) => {
            const Icon = item.icon;
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setScreen(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                  active ? 'text-[#0B5D4B]' : 'text-slate-500'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="absolute -top-1 -right-2 px-1 min-w-[14px] h-[14px] rounded-full bg-amber-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Create Task Modal */}
        <CreateTaskModal
          isOpen={createOpen}
          initialCategory={createCategory}
          userProfile={userProfile}
          universities={universities}
          familyProfiles={familyProfiles}
          onClose={() => setCreateOpen(false)}
          onRequireSignIn={() => {
            setCreateOpen(false);
            setScreen('auth');
          }}
          onRequireUniversityVerification={() => {
            setCreateOpen(false);
            setScreen('verification');
          }}
          onCreated={(id) => {
            setCreateOpen(false);
            setActiveTaskId(id);
          }}
        />

        {/* Send Offer Modal */}
        <SendOfferModal
          task={sendOfferTask}
          userProfile={userProfile}
          onClose={() => setSendOfferTask(null)}
          onRequireSignIn={() => {
            setSendOfferTask(null);
            setScreen('auth');
          }}
          onSubmitted={() => {
            setSendOfferTask(null);
          }}
        />

        {/* Task Detail Drawer */}
        <TaskDetailDrawer
          task={activeTask}
          userProfile={userProfile}
          onClose={() => setActiveTaskId(null)}
          onRequireSignIn={() => {
            setActiveTaskId(null);
            setScreen('auth');
          }}
          onOpenUserProfile={(uid) => setInspectedUserUid(uid)}
        />

        {/* Notifications Drawer */}
        {notifOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-sm flex justify-end">
            <div className="bg-white w-full max-w-md h-full border-l border-slate-200 flex flex-col">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Notifications</h2>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-10">
                    No notifications yet. Offer alerts, chat replies, and campus updates appear here.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        if (!n.read) void markNotificationRead(n.id);
                        if (n.taskId) {
                          setActiveTaskId(n.taskId);
                          setNotifOpen(false);
                        }
                      }}
                      className={`w-full text-left p-3.5 rounded-xl border text-xs space-y-1 ${
                        n.read
                          ? 'bg-white border-slate-200 text-slate-600'
                          : 'bg-emerald-50/60 border-emerald-200 text-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{n.title}</span>
                        <span className="text-slate-400">{formatRelativeTime(n.createdAt)}</span>
                      </div>
                      <p>{n.body}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Public Helper / Requester Profile Modal */}
        {inspectedUser && (
          <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{inspectedUser.displayName}</h3>
                  <p className="text-xs text-[#0B5D4B] font-medium">
                    {inspectedUser.area}, {inspectedUser.city} ·{' '}
                    {inspectedUser.verificationLevel.replace('_', ' ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedUserUid(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-600">{inspectedUser.bio}</p>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#F8FAF9]">
                  <div className="text-slate-500">Rating</div>
                  <div className="font-bold text-slate-900 tabular-nums">
                    ★ {(inspectedUser.ratingAvg ?? 5).toFixed(1)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8FAF9]">
                  <div className="text-slate-500">Completed Tasks</div>
                  <div className="font-bold text-slate-900 tabular-nums">
                    {inspectedUser.completedTasksCount ?? 0}
                  </div>
                </div>
              </div>
              {inspectedReviews.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100 max-h-40 overflow-y-auto">
                  <div className="text-xs font-semibold text-slate-800">Community Reviews</div>
                  {inspectedReviews.map((r) => (
                    <div key={r.id} className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl">
                      <span className="font-semibold text-slate-900">
                        {r.reviewerName} (★ {r.overallRating})
                      </span>
                      {r.comment ? ` — ${r.comment}` : ''}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
