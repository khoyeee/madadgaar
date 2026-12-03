import React, { useEffect, useState } from 'react';
import {
  collection,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Flag,
  Lock,
  MapPin,
  MessageSquare,
  Send,
  ShieldCheck,
  Star,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { formatPkr } from '../constants/lahoreData';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { calculateFeeBreakdown, PAYMENT_GATEWAYS } from '../lib/paymentAdapter';
import {
  acceptOfferAndLockTask,
  authorizeSandboxPayment,
  counterOffer,
  createNotification,
  formatRelativeTime,
  getTaskPrivateDetails,
  recordTaskCheckIn,
  rejectTaskOffer,
  releaseSandboxPayment,
  sendChatMessage,
  submitSafetyReport,
  submitTaskOffer,
  submitTaskReview,
  subscribeTaskMessages,
  timestampToMs,
  updateOwnOffer,
  updateTaskFields,
} from '../services/firestoreService';
import {
  ChatMessage,
  PaymentGatewayId,
  PaymentTransaction,
  ReviewItem,
  TaskCheckIn,
  TaskItem,
  TaskOffer,
  TaskPrivateDetails,
  UserProfile,
} from '../types';
import { LahoreMap } from './LahoreMap';

interface TaskDetailDrawerProps {
  task: TaskItem | null;
  userProfile: UserProfile | null;
  onClose: () => void;
  onRequireSignIn: () => void;
  onOpenUserProfile: (uid: string) => void;
}

type TabKey = 'details' | 'offers' | 'chat' | 'tracking' | 'payment' | 'review';

const WORKFLOW_STEPS: { key: TaskItem['status']; label: string }[] = [
  { key: 'open', label: 'Open' },
  { key: 'offers_received', label: 'Offers' },
  { key: 'negotiating', label: 'Negotiating' },
  { key: 'helper_selected', label: 'Assigned' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'completed', label: 'Completed' },
  { key: 'payment_released', label: 'Paid' },
  { key: 'closed', label: 'Closed' },
];

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({
  task,
  userProfile,
  onClose,
  onRequireSignIn,
  onOpenUserProfile,
}) => {
  const [activeTab, setActiveTab] = useState<TabKey>('details');
  const [offers, setOffers] = useState<TaskOffer[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [checkIns, setCheckIns] = useState<TaskCheckIn[]>([]);
  const [privateDetails, setPrivateDetails] = useState<TaskPrivateDetails | null>(null);
  const [taskTx, setTaskTx] = useState<PaymentTransaction | null>(null);
  const [taskReviews, setTaskReviews] = useState<ReviewItem[]>([]);

  // Form states
  const [offerAmount, setOfferAmount] = useState<number>(500);
  const [offerMsg, setOfferMsg] = useState('');
  const [expectedCompletionTime, setExpectedCompletionTime] = useState('Within 1 hour');
  const [counterInputs, setCounterInputs] = useState<Record<string, number>>({});
  const [chatText, setChatText] = useState('');
  const [chatPartnerUid, setChatPartnerUid] = useState<string>('');
  const [checkInNote, setCheckInNote] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [selectedGateway, setSelectedGateway] = useState<PaymentGatewayId>('jazzcash');

  // Review form
  const [overallRating, setOverallRating] = useState(5);
  const [commRating, setCommRating] = useState(5);
  const [punctRating, setPunctRating] = useState(5);
  const [qualRating, setQualRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // Safety report
  const [showReportBox, setShowReportBox] = useState(false);
  const [reportCategory, setReportCategory] = useState<'safety' | 'dispute' | 'inappropriate' | 'emergency'>('safety');
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!task) return;
    setOfferAmount(task.proposedAmountPkr);
    setExpectedCompletionTime(task.urgency === 'urgent' ? 'Within 30 mins' : 'Within 1 hour');
    setActiveTab('details');
    setFeedback(null);
    setShowReportBox(false);
  }, [task?.id]);

  // Subscribe to offers, messages, check-ins, reviews, private details when signed in
  useEffect(() => {
    if (!task || !userProfile) {
      setOffers([]);
      setMessages([]);
      setCheckIns([]);
      setPrivateDetails(null);
      setTaskTx(null);
      setTaskReviews([]);
      return;
    }

    const isRequester = userProfile.uid === task.requesterUid;
    const isSelectedHelper = userProfile.uid === task.selectedHelperUid;
    const isAdmin = userProfile.role === 'admin';

    if (isRequester || isSelectedHelper || isAdmin) {
      void getTaskPrivateDetails(task.id).then(setPrivateDetails);
    } else {
      setPrivateDetails(null);
    }

    const unsubOffers = onSnapshot(
      query(collection(db, 'tasks', task.id, 'offers'), where('taskId', '==', task.id)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as TaskOffer)
          .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
        setOffers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `tasks/${task.id}/offers`)
    );

    const unsubMsgs = subscribeTaskMessages(task.id, userProfile.uid, isAdmin, setMessages);

    const unsubCheckIns = onSnapshot(
      query(collection(db, 'tasks', task.id, 'checkIns'), where('taskId', '==', task.id)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as TaskCheckIn)
          .sort((a, b) => timestampToMs(a.createdAt) - timestampToMs(b.createdAt));
        setCheckIns(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `tasks/${task.id}/checkIns`)
    );

    const unsubReviews = onSnapshot(
      query(collection(db, 'reviews'), where('taskId', '==', task.id)),
      (snap) => {
        setTaskReviews(snap.docs.map((d) => d.data() as ReviewItem));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reviews')
    );

    let unsubTx = () => {};
    if (isRequester || isSelectedHelper || isAdmin) {
      const field = isRequester ? 'payerUid' : 'payeeUid';
      unsubTx = onSnapshot(
        query(collection(db, 'transactions'), where(field, '==', userProfile.uid)),
        (snap) => {
          const found = snap.docs
            .map((d) => d.data() as PaymentTransaction)
            .find((tx) => tx.taskId === task.id);
          setTaskTx(found || null);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
      );
    }

    return () => {
      unsubOffers();
      unsubMsgs();
      unsubCheckIns();
      unsubReviews();
      unsubTx();
    };
  }, [task?.id, task?.selectedHelperUid, userProfile?.uid]);

  if (!task) return null;

  const isRequester = userProfile?.uid === task.requesterUid;
  const isSelectedHelper = userProfile?.uid === task.selectedHelperUid;
  const isAdmin = userProfile?.role === 'admin';
  const myOffer = offers.find((o) => o.helperUid === userProfile?.uid && o.status !== 'withdrawn');
  const activeOffers = offers.filter((o) => o.status !== 'withdrawn');
  const agreedAmount = task.agreedAmountPkr || task.proposedAmountPkr;
  const feeBreakdown = calculateFeeBreakdown(agreedAmount);

  const resolvedChatRecipient = (() => {
    if (!userProfile) return '';
    if (isRequester) {
      return (
        task.selectedHelperUid ||
        chatPartnerUid ||
        activeOffers[0]?.helperUid ||
        ''
      );
    }
    return task.requesterUid;
  })();

  const handleSendOffer = async () => {
    if (!userProfile) return onRequireSignIn();
    if (isRequester) {
      setFeedback({ type: 'err', text: 'You cannot place an offer on your own task.' });
      return;
    }
    if (task.requesterUid.startsWith('demo_')) {
      setFeedback({
        type: 'err',
        text: 'Sample demo tasks are read-only showcases. Post a real task or sign in with a second account to submit live bids.',
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await submitTaskOffer({
        task,
        helper: userProfile,
        amountPkr: offerAmount,
        message: offerMsg,
        expectedCompletionTime,
      });
      setOfferMsg('');
      setFeedback({ type: 'ok', text: 'Your offer was sent to the requester.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Offer failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRejectOffer = async (offer: TaskOffer) => {
    setBusy(true);
    setFeedback(null);
    try {
      await rejectTaskOffer({
        taskTitle: task.title,
        offer,
      });
      setFeedback({
        type: 'ok',
        text: `Rejected ${offer.helperName}'s offer. It remains in offer history.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to reject offer.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRequesterMarkCompleted = async () => {
    if (!userProfile || !isRequester) return;
    setBusy(true);
    setFeedback(null);
    try {
      await updateTaskFields(task.id, { status: 'completed' });
      if (task.selectedHelperUid) {
        await createNotification({
          recipientUid: task.selectedHelperUid,
          title: 'Task confirmed completed',
          body: `${userProfile.displayName} confirmed completion of "${task.title}". You can now rate each other.`,
          type: 'status',
          taskId: task.id,
        });
      }
      setFeedback({
        type: 'ok',
        text: 'Task marked as Completed. You can now leave a rating and review in the Reviews tab.',
      });
      setActiveTab('review');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to update status.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSendMessage = async () => {
    if (!userProfile) return onRequireSignIn();
    if (!chatText.trim()) return;
    if (!resolvedChatRecipient || resolvedChatRecipient.startsWith('demo_')) {
      setFeedback({
        type: 'err',
        text: 'Select an active helper/requester conversation to message in real time.',
      });
      return;
    }
    setBusy(true);
    try {
      await sendChatMessage({
        taskId: task.id,
        senderUid: userProfile.uid,
        senderName: userProfile.displayName,
        recipientUid: resolvedChatRecipient,
        text: chatText,
      });
      setChatText('');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Message failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCheckIn = async (type: TaskCheckIn['type']) => {
    if (!userProfile) return onRequireSignIn();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await recordTaskCheckIn({
        task,
        helperUid: userProfile.uid,
        type,
        note: checkInNote,
        areaLabel: task.dropoffArea,
        otpInput,
      });
      setCheckInNote('');
      setOtpInput('');
      setFeedback({
        type: 'ok',
        text:
          type === 'checkout' || type === 'completed'
            ? res.otpMatched
              ? 'Visit completion recorded with verified OTP.'
              : 'Completion logged (OTP did not match — requester can review).'
            : `Milestone "${type.replace('_', ' ')}" recorded.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Check-in failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAuthorizeSandbox = async () => {
    if (!userProfile) return onRequireSignIn();
    setBusy(true);
    setFeedback(null);
    try {
      await authorizeSandboxPayment({ task, gateway: selectedGateway });
      setFeedback({
        type: 'ok',
        text: 'Sandbox payment authorized. Task is now Confirmed.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Checkout failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReleaseSandbox = async () => {
    if (!taskTx) return;
    setBusy(true);
    setFeedback(null);
    try {
      await releaseSandboxPayment({ task, transaction: taskTx });
      setFeedback({ type: 'ok', text: 'Sandbox payout released and recorded.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Release failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReview = async () => {
    if (!userProfile) return onRequireSignIn();
    const revieweeUid = isRequester ? task.selectedHelperUid : task.requesterUid;
    if (!revieweeUid) return;
    setBusy(true);
    setFeedback(null);
    try {
      await submitTaskReview({
        task,
        reviewerUid: userProfile.uid,
        reviewerName: userProfile.displayName,
        revieweeUid,
        reviewerRole: isRequester ? 'requester' : 'helper',
        overallRating,
        communicationRating: commRating,
        punctualityRating: punctRating,
        qualityRating: qualRating,
        comment: reviewComment,
      });
      if (task.status === 'payment_released') {
        await updateTaskFields(task.id, { status: 'closed' });
      }
      setReviewComment('');
      setFeedback({ type: 'ok', text: 'Your review has been published.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Review failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSafetyReport = async () => {
    if (!userProfile) return onRequireSignIn();
    if (reportReason.trim().length < 3 || reportDetails.trim().length < 5) {
      setFeedback({ type: 'err', text: 'Please fill in both reason and details.' });
      return;
    }
    setBusy(true);
    try {
      await submitSafetyReport({
        reporterUid: userProfile.uid,
        targetUid: isRequester ? task.selectedHelperUid : task.requesterUid,
        taskId: task.id,
        category: reportCategory,
        reason: reportReason,
        details: reportDetails,
      });
      if (reportCategory === 'dispute' && (isRequester || isSelectedHelper)) {
        await updateTaskFields(task.id, { status: 'disputed' });
      }
      setShowReportBox(false);
      setReportReason('');
      setReportDetails('');
      setFeedback({ type: 'ok', text: 'Safety report submitted to Madadgaaar Trust & Safety.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Report failed.' });
    } finally {
      setBusy(false);
    }
  };

  const currentStepIndex = Math.max(
    0,
    WORKFLOW_STEPS.findIndex((s) => s.key === task.status)
  );

  const alreadyReviewed = taskReviews.some((r) => r.reviewerUid === userProfile?.uid);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex justify-end">
      <div className="bg-white w-full max-w-3xl h-full flex flex-col border-l border-slate-200 overflow-hidden">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-[#0B5D4B] uppercase tracking-wide">
                {task.category}
              </span>
              <span aria-hidden="true">·</span>
              <span>{task.subCategory}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{task.status.replace('_', ' ')}</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 truncate">{task.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close task details"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Strip */}
        <div className="px-6 border-b border-slate-200 flex items-center gap-1 overflow-x-auto bg-slate-50/70">
          {(
            [
              { id: 'details', label: 'Details' },
              { id: 'offers', label: `Offers (${activeOffers.length})` },
              { id: 'chat', label: `Chat (${messages.length})` },
              { id: 'tracking', label: 'Tracking' },
              { id: 'payment', label: 'Payment' },
              { id: 'review', label: 'Reviews' },
            ] as { id: TabKey; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === t.id
                  ? 'border-[#0B5D4B] text-[#0B5D4B]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {feedback && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Status Workflow Stepper */}
          <div className="bg-[#F8FAF9] border border-slate-200 rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
              <span>Task Lifecycle</span>
              <span className="font-mono-tabular font-semibold text-slate-900">
                {formatPkr(agreedAmount)}
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-9 gap-1.5">
              {WORKFLOW_STEPS.map((st, idx) => {
                const done = idx <= currentStepIndex;
                return (
                  <div key={st.key} className="space-y-1">
                    <div
                      className={`h-1.5 rounded-full ${
                        done ? 'bg-[#0B5D4B]' : 'bg-slate-200'
                      }`}
                    />
                    <div
                      className={`text-[10px] truncate ${
                        done ? 'font-semibold text-slate-900' : 'text-slate-400'
                      }`}
                    >
                      {st.label}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {activeTab === 'details' && (
            <div className="space-y-6">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900">Task Brief</h3>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {task.description}
                </p>
                {task.specialInstructions && (
                  <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3">
                    Special instructions: {task.specialInstructions}
                  </p>
                )}
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl border border-slate-200 space-y-1.5">
                  <div className="text-xs text-slate-500">Pickup Area</div>
                  <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#0B5D4B]" />
                    {task.pickupArea}
                  </div>
                  {privateDetails?.exactPickupAddress ? (
                    <div className="text-xs text-[#0B5D4B] pt-1">
                      Private address: {privateDetails.exactPickupAddress}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400 flex items-center gap-1 pt-1">
                      <Lock className="w-3 h-3" /> Exact address unlocked after helper selection
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 space-y-1.5">
                  <div className="text-xs text-slate-500">Destination Area</div>
                  <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-amber-700" />
                    {task.dropoffArea}
                  </div>
                  {privateDetails?.exactDropoffAddress ? (
                    <div className="text-xs text-[#0B5D4B] pt-1">
                      Private address: {privateDetails.exactDropoffAddress}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400 flex items-center gap-1 pt-1">
                      <Lock className="w-3 h-3" /> Exact address unlocked after helper selection
                    </div>
                  )}
                </div>
              </div>

              {task.category === 'overseas' && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2 text-xs text-amber-950">
                  <div className="font-semibold">Overseas Family Assistance Safeguards</div>
                  <p>
                    Helpers provide accompaniment, errands, and companionship only — not clinical nursing or medical treatment.
                  </p>
                  {privateDetails && (
                    <div className="pt-2 border-t border-amber-200/70 space-y-1">
                      <div>Family Member: {privateDetails.familyMemberName || 'Listed on file'}</div>
                      <div>
                        Emergency Contact: {privateDetails.emergencyContactName} ({privateDetails.emergencyContactPhone})
                      </div>
                      {task.visitOtp && (
                        <div className="font-mono-tabular font-semibold">
                          Visit Completion OTP: {task.visitOtp}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <LahoreMap highlightedTask={task} selectedAreaName={task.pickupArea} heightClass="h-56" />

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 text-xs text-slate-600">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenUserProfile(task.requesterUid)}
                    className="font-medium text-slate-900 hover:text-[#0B5D4B] underline"
                  >
                    Requester: {task.requesterName}
                  </button>
                  {task.selectedHelperUid && (
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile(task.selectedHelperUid!)}
                      className="font-medium text-[#0B5D4B] underline"
                    >
                      Helper: {task.selectedHelperName}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isRequester &&
                    ['helper_selected', 'confirmed', 'in_progress'].includes(task.status) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRequesterMarkCompleted()}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0B5D4B] text-white hover:bg-[#094A3B] font-semibold"
                      >
                        Confirm Task Completed
                      </button>
                    )}
                  {isRequester &&
                    ['completed', 'payment_released', 'closed'].includes(task.status) &&
                    !alreadyReviewed && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('review')}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-600 text-white hover:bg-amber-700 font-semibold"
                      >
                        Rate Helper
                      </button>
                    )}
                  {isRequester &&
                    ['draft', 'open', 'offers_received', 'negotiating'].includes(task.status) && (
                      <button
                        type="button"
                        onClick={() => void updateTaskFields(task.id, { status: 'cancelled' })}
                        className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 font-medium"
                      >
                        Cancel Task
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => setShowReportBox((v) => !v)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Report / Dispute
                  </button>
                </div>
              </div>

              {showReportBox && (
                <div className="p-4 rounded-2xl border border-red-200 bg-red-50/40 space-y-3">
                  <div className="text-sm font-semibold text-slate-900">
                    Submit Safety Report or Payment Dispute
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <select
                      value={reportCategory}
                      onChange={(e) => setReportCategory(e.target.value as typeof reportCategory)}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                    >
                      <option value="safety">Safety Concern</option>
                      <option value="dispute">Payment / Task Dispute</option>
                      <option value="inappropriate">Inappropriate Behavior</option>
                      <option value="emergency">Urgent Family Escalation</option>
                    </select>
                    <input
                      type="text"
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      placeholder="Short summary..."
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="Describe what happened..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSafetyReport()}
                    className="px-4 py-2 rounded-xl bg-red-700 text-white text-xs font-semibold hover:bg-red-800"
                  >
                    Submit Report
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'offers' && (
            <div className="space-y-5">
              {task.selectedHelperUid && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-center justify-between gap-3">
                  <div>
                    <span className="font-semibold">
                      Task Assigned to {task.selectedHelperName || 'selected helper'}.
                    </span>{' '}
                    Further offers are automatically closed for this task.
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('tracking')}
                    className="font-semibold underline shrink-0"
                  >
                    View Progress
                  </button>
                </div>
              )}

              {!isRequester &&
                !task.selectedHelperUid &&
                ['open', 'offers_received', 'negotiating'].includes(task.status) && (
                  <div className="p-5 rounded-2xl border border-slate-200 bg-[#F8FAF9] space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {myOffer && (myOffer.status === 'pending' || myOffer.status === 'countered')
                        ? 'Update Your Active Offer'
                        : 'Send an Offer'}
                    </h3>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs text-slate-600">Proposed Price (PKR)</span>
                        <input
                          type="number"
                          min={50}
                          max={500000}
                          value={offerAmount}
                          onChange={(e) => setOfferAmount(Number(e.target.value) || 0)}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white font-mono-tabular"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs text-slate-600">Expected Completion Time</span>
                        <input
                          type="text"
                          maxLength={80}
                          value={expectedCompletionTime}
                          onChange={(e) => setExpectedCompletionTime(e.target.value)}
                          placeholder="e.g., Within 45 mins"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                        />
                      </label>
                      <label className="block sm:col-span-2 space-y-1">
                        <span className="text-xs text-slate-600">Short Message to Requester</span>
                        <input
                          type="text"
                          value={offerMsg}
                          onChange={(e) => setOfferMsg(e.target.value)}
                          placeholder="Availability, proximity in Lahore, or delivery timeline..."
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {!myOffer || myOffer.status === 'rejected' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSendOffer()}
                          className="px-4 py-2 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold hover:bg-[#094A3B]"
                        >
                          Submit Offer ({formatPkr(offerAmount)})
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void updateOwnOffer({
                                taskId: task.id,
                                offerId: myOffer.id,
                                amountPkr: offerAmount,
                                message: offerMsg || myOffer.message,
                                expectedCompletionTime,
                                status: 'pending',
                              })
                            }
                            className="px-4 py-2 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold"
                          >
                            Update Offer
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void updateOwnOffer({
                                taskId: task.id,
                                offerId: myOffer.id,
                                status: 'withdrawn',
                              })
                            }
                            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-medium"
                          >
                            Withdraw Offer
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Submitted Offers ({activeOffers.length})
                </h3>
                {activeOffers.length === 0 ? (
                  <div className="p-6 text-center border border-dashed border-slate-200 rounded-2xl text-sm text-slate-500">
                    No active offers yet. Helpers nearby in {task.pickupArea} will appear here.
                  </div>
                ) : (
                  activeOffers.map((offer) => (
                    <div
                      key={offer.id}
                      className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          {offer.helperPhotoURL ? (
                            <img
                              src={offer.helperPhotoURL}
                              alt={offer.helperName}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B5D4B] flex items-center justify-center font-bold text-xs shrink-0">
                              {offer.helperName.slice(0, 1).toUpperCase()}
                            </div>
                          )}

                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenUserProfile(offer.helperUid)}
                                className="text-sm font-semibold text-slate-900 hover:text-[#0B5D4B] underline"
                              >
                                {offer.helperName}
                              </button>
                              {offer.helperVerified && (
                                <span className="text-xs text-[#0B5D4B] font-medium inline-flex items-center gap-1">
                                  <ShieldCheck className="w-3.5 h-3.5" /> Verified
                                </span>
                              )}
                              <span className="text-xs text-slate-500 tabular-nums">
                                ★ {(offer.helperRating ?? 5).toFixed(1)}
                              </span>
                            </div>
                            {offer.message && (
                              <p className="text-xs text-slate-600 mt-1">{offer.message}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-1">
                              {offer.expectedCompletionTime && (
                                <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                                  <Clock className="w-3 h-3 text-[#0B5D4B]" />
                                  {offer.expectedCompletionTime}
                                </span>
                              )}
                              <span>Submitted {formatRelativeTime(offer.createdAt)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-base font-bold text-slate-900 font-mono-tabular">
                            {formatPkr(offer.counterAmountPkr || offer.amountPkr)}
                          </div>
                          <div
                            className={`text-xs font-semibold capitalize ${
                              offer.status === 'accepted'
                                ? 'text-emerald-700'
                                : offer.status === 'rejected'
                                  ? 'text-red-600'
                                  : 'text-slate-500'
                            }`}
                          >
                            {offer.status}
                            {offer.counterAmountPkr
                              ? ` (Counter from ${formatPkr(offer.amountPkr)})`
                              : ''}
                          </div>
                        </div>
                      </div>

                      {isRequester &&
                        !task.selectedHelperUid &&
                        (offer.status === 'pending' || offer.status === 'countered') && (
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void acceptOfferAndLockTask({
                                  task,
                                  offer,
                                  allOffers: activeOffers,
                                })
                              }
                              className="px-3.5 py-2 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold hover:bg-[#094A3B]"
                            >
                              Accept & Lock Helper
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRejectOffer(offer)}
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={50}
                                max={500000}
                                value={counterInputs[offer.id] ?? offer.amountPkr}
                                onChange={(e) =>
                                  setCounterInputs((prev) => ({
                                    ...prev,
                                    [offer.id]: Number(e.target.value) || 0,
                                  }))
                                }
                                className="w-24 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono-tabular"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void counterOffer({
                                    task,
                                    offer,
                                    counterAmountPkr: counterInputs[offer.id] ?? offer.amountPkr,
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50"
                              >
                                Counteroffer
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setChatPartnerUid(offer.helperUid);
                                setActiveTab('chat');
                              }}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium text-[#0B5D4B] hover:bg-emerald-50 inline-flex items-center gap-1"
                            >
                              <MessageSquare className="w-3.5 h-3.5" /> Chat
                            </button>
                          </div>
                        )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'chat' && (
            <div className="space-y-4">
              {isRequester && !task.selectedHelperUid && activeOffers.length > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-600">Negotiating with:</span>
                  <select
                    value={resolvedChatRecipient}
                    onChange={(e) => setChatPartnerUid(e.target.value)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white"
                  >
                    {activeOffers.map((o) => (
                      <option key={o.id} value={o.helperUid}>
                        {o.helperName} ({formatPkr(o.counterAmountPkr || o.amountPkr)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="border border-slate-200 rounded-2xl bg-[#F8FAF9] p-4 h-72 overflow-y-auto space-y-3">
                {messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center">
                    Real-time messages for this task appear here. Never share private phone numbers unnecessarily.
                  </div>
                ) : (
                  messages.map((m) => {
                    const mine = m.senderUid === userProfile?.uid;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm ${
                            mine
                              ? 'bg-[#0B5D4B] text-white'
                              : 'bg-white border border-slate-200 text-slate-900'
                          }`}
                        >
                          <div className="text-[11px] opacity-75 mb-0.5">
                            {m.senderName} · {formatRelativeTime(m.createdAt)}
                          </div>
                          <div>{m.text}</div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSendMessage();
                  }}
                  placeholder="Write a message about pickup, timing, or offer..."
                  className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0B5D4B]"
                />
                <button
                  type="button"
                  disabled={busy || !chatText.trim()}
                  onClick={() => void handleSendMessage()}
                  className="px-4 py-2.5 rounded-xl bg-[#0B5D4B] text-white text-sm font-medium hover:bg-[#094A3B] disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" /> Send
                </button>
              </div>
            </div>
          )}

          {activeTab === 'tracking' && (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Check-In & Progress Timeline
                  </h3>
                  {task.visitOtp && (isRequester || isAdmin) && (
                    <span className="text-xs font-mono-tabular font-semibold text-[#0B5D4B]">
                      Completion OTP: {task.visitOtp}
                    </span>
                  )}
                </div>

                {checkIns.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No milestones logged yet. Once a helper is confirmed, arrival and completion check-ins appear here.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {checkIns.map((chk) => (
                      <div
                        key={chk.id}
                        className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#F8FAF9] border border-slate-200 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-slate-900 capitalize">
                            {chk.type.replace('_', ' ')}
                            {chk.otpVerified ? ' · OTP Verified' : ''}
                          </div>
                          {chk.note && <div className="text-slate-600 mt-0.5">{chk.note}</div>}
                        </div>
                        <div className="text-slate-500 shrink-0">
                          {formatRelativeTime(chk.createdAt)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {isSelectedHelper &&
                  ['confirmed', 'helper_selected', 'in_progress'].includes(task.status) && (
                    <div className="pt-3 border-t border-slate-100 space-y-3">
                      <div className="grid sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={checkInNote}
                          onChange={(e) => setCheckInNote(e.target.value)}
                          placeholder="Visit / delivery update note..."
                          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          value={otpInput}
                          onChange={(e) => setOtpInput(e.target.value)}
                          placeholder="Enter 4-digit Visit OTP (for completion)"
                          className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono-tabular"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCheckIn('arrived')}
                          className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold hover:bg-slate-50"
                        >
                          Check In (Arrived)
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCheckIn('in_progress')}
                          className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold hover:bg-slate-50"
                        >
                          Mark In Progress
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleCheckIn(
                              task.category === 'overseas' ? 'checkout' : 'completed'
                            )
                          }
                          className="px-4 py-2 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold hover:bg-[#094A3B]"
                        >
                          {task.category === 'overseas'
                            ? 'Check Out & Complete Visit'
                            : 'Mark Completed'}
                        </button>
                      </div>
                    </div>
                  )}

                {isRequester &&
                  ['helper_selected', 'confirmed', 'in_progress'].includes(task.status) && (
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-slate-600">
                        Satisfied with the task progress? Confirm completion to unlock ratings.
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRequesterMarkCompleted()}
                        className="px-4 py-2 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold hover:bg-[#094A3B]"
                      >
                        Confirm Task Completed
                      </button>
                    </div>
                  )}
              </div>
            </div>
          )}

          {activeTab === 'payment' && (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                Sandbox Payment Notice: Gateway adapters below simulate authorization and payout tracking in development. Live JazzCash, Easypaisa, or card settlement is not enabled until production merchant keys are configured.
              </div>

              <div className="p-5 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">Agreed Task Amount</span>
                  <span className="font-mono-tabular font-semibold text-slate-900">
                    {formatPkr(feeBreakdown.grossAmountPkr)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">Platform Service Fee (5%)</span>
                  <span className="font-mono-tabular text-slate-700">
                    {formatPkr(feeBreakdown.platformFeePkr)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm pt-2 border-t border-slate-100">
                  <span className="font-semibold text-slate-900">Helper Net Payout</span>
                  <span className="font-mono-tabular font-bold text-[#0B5D4B]">
                    {formatPkr(feeBreakdown.netPayoutPkr)}
                  </span>
                </div>
              </div>

              {isRequester && task.status === 'helper_selected' && !taskTx && (
                <div className="space-y-3">
                  <div className="text-sm font-semibold text-slate-900">
                    Select Payment Method (Sandbox Adapter)
                  </div>
                  <div className="grid gap-2">
                    {PAYMENT_GATEWAYS.map((gw) => (
                      <button
                        key={gw.id}
                        type="button"
                        onClick={() => setSelectedGateway(gw.id)}
                        className={`p-3.5 rounded-xl border text-left transition-colors ${
                          selectedGateway === gw.id
                            ? 'border-[#0B5D4B] bg-emerald-50/40'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-slate-900">{gw.label}</span>
                          <span className="text-xs text-slate-500">{gw.regionNote}</span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">{gw.processingNote}</p>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAuthorizeSandbox()}
                    className="w-full py-3 rounded-xl bg-[#0B5D4B] text-white text-sm font-semibold hover:bg-[#094A3B] inline-flex items-center justify-center gap-2"
                  >
                    <CreditCard className="w-4 h-4" />
                    Confirm Task via Sandbox ({formatPkr(feeBreakdown.grossAmountPkr)})
                  </button>
                </div>
              )}

              {taskTx && (
                <div className="p-4 rounded-2xl border border-slate-200 bg-[#F8FAF9] space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">
                      Transaction {taskTx.referenceCode}
                    </span>
                    <span className="capitalize font-medium text-[#0B5D4B]">
                      {taskTx.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-slate-600">
                    Gateway: {taskTx.gateway} · Amount: {formatPkr(taskTx.grossAmountPkr)}
                  </div>
                  {isRequester &&
                    task.status === 'completed' &&
                    taskTx.status === 'sandbox_authorized' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReleaseSandbox()}
                        className="mt-2 px-4 py-2 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold hover:bg-[#094A3B]"
                      >
                        Confirm Completion & Release Sandbox Payout
                      </button>
                    )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'review' && (
            <div className="space-y-5">
              {(isRequester || isSelectedHelper) &&
                ['completed', 'payment_released', 'closed'].includes(task.status) &&
                !alreadyReviewed && (
                  <div className="p-5 rounded-2xl border border-slate-200 bg-[#F8FAF9] space-y-4">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Rate Your Experience
                    </h3>
                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      {[
                        { label: 'Overall Rating', val: overallRating, set: setOverallRating },
                        { label: 'Communication', val: commRating, set: setCommRating },
                        { label: 'Punctuality', val: punctRating, set: setPunctRating },
                        { label: 'Task Quality', val: qualRating, set: setQualRating },
                      ].map((row) => (
                        <div key={row.label} className="flex items-center justify-between bg-white border border-slate-200 rounded-xl px-3 py-2">
                          <span className="text-slate-700 font-medium">{row.label}</span>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() => row.set(n)}
                                className="p-0.5"
                              >
                                <Star
                                  className={`w-4 h-4 ${
                                    n <= row.val
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-slate-300'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    <textarea
                      rows={2}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Share constructive feedback for the community..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSubmitReview()}
                      className="px-4 py-2.5 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold hover:bg-[#094A3B]"
                    >
                      Submit Review
                    </button>
                  </div>
                )}

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Task Reviews ({taskReviews.length})
                </h3>
                {taskReviews.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Reviews unlock once the task is completed by both parties.
                  </p>
                ) : (
                  taskReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-4 rounded-2xl border border-slate-200 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">
                          {rev.reviewerName} ({rev.reviewerRole})
                        </span>
                        <span className="font-mono-tabular font-semibold text-amber-700">
                          ★ {rev.overallRating}.0
                        </span>
                      </div>
                      <div className="text-slate-500">
                        Communication {rev.communicationRating}/5 · Punctuality{' '}
                        {rev.punctualityRating}/5 · Quality {rev.qualityRating}/5
                      </div>
                      {rev.comment && <p className="text-sm text-slate-700">{rev.comment}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
