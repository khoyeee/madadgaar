import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Star,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import { formatPkr } from '../constants/lahoreData';
import {
  acceptOfferAndLockTask,
  formatRelativeTime,
  markOffersSeenByOwner,
  rejectTaskOffer,
  timestampToMs,
  updateOwnOffer,
  updateTaskFields,
} from '../services/firestoreService';
import { TaskCategory, TaskItem, TaskOffer, UserProfile } from '../types';

interface OffersHubProps {
  userProfile: UserProfile | null;
  tasks: TaskItem[];
  availableTasks: TaskItem[];
  usersById: Map<string, UserProfile>;
  receivedOffers: TaskOffer[];
  myOffers: TaskOffer[];
  myOfferByTaskId: Map<string, TaskOffer>;
  onRequireSignIn: () => void;
  onOpenTask: (taskId: string) => void;
  onSendOffer: (task: TaskItem) => void;
  onOpenUserProfile: (uid: string) => void;
  onBrowseTasks: () => void;
  onPostTask: () => void;
}

type OffersTab = 'browse' | 'received' | 'my_offers' | 'my_posted';

const OFFER_STATUS_BADGE: Record<
  TaskOffer['status'],
  { label: string; cls: string }
> = {
  pending: {
    label: 'Pending',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  countered: {
    label: 'Countered',
    cls: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  accepted: {
    label: 'Accepted',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  rejected: {
    label: 'Rejected',
    cls: 'bg-red-50 text-red-700 border-red-200',
  },
  withdrawn: {
    label: 'Withdrawn',
    cls: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

const CATEGORY_LABEL: Record<TaskCategory, string> = {
  citywide: 'Citywide Lahore',
  university: 'University Campus',
  overseas: 'Overseas Family Care',
};

function getFriendlyTaskStatus(status: TaskItem['status']): string {
  switch (status) {
    case 'open':
    case 'offers_received':
    case 'negotiating':
      return 'Open';
    case 'helper_selected':
    case 'confirmed':
      return 'Assigned';
    case 'in_progress':
      return 'In Progress';
    case 'completed':
    case 'payment_released':
    case 'closed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    case 'disputed':
      return 'Disputed';
    case 'refunded':
      return 'Refunded';
    default:
      return 'Draft';
  }
}

function formatOfferDate(val: unknown): string {
  const ms = timestampToMs(val);
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleString('en-PK', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const OffersHub: React.FC<OffersHubProps> = ({
  userProfile,
  tasks,
  availableTasks,
  usersById,
  receivedOffers,
  myOffers,
  myOfferByTaskId,
  onRequireSignIn,
  onOpenTask,
  onSendOffer,
  onOpenUserProfile,
  onBrowseTasks,
  onPostTask,
}) => {
  const unseenReceivedCount = useMemo(
    () =>
      receivedOffers.filter(
        (o) => o.seenByOwner === false && (o.status === 'pending' || o.status === 'countered')
      ).length,
    [receivedOffers]
  );

  const [activeTab, setActiveTab] = useState<OffersTab>(() =>
    unseenReceivedCount > 0 ? 'received' : 'browse'
  );
  const [browseCat, setBrowseCat] = useState<'all' | TaskCategory>('all');
  const [browseSearch, setBrowseSearch] = useState('');
  const [selectedTaskFilter, setSelectedTaskFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'lowest_price' | 'highest_rating'>('newest');
  const [myOfferFilter, setMyOfferFilter] = useState<'all' | 'pending' | 'accepted' | 'rejected'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Automatically clear unseen count when viewing Received Offers
  useEffect(() => {
    if (!userProfile || activeTab !== 'received') return;
    if (unseenReceivedCount > 0) {
      void markOffersSeenByOwner(receivedOffers);
    }
  }, [activeTab, userProfile?.uid, unseenReceivedCount, receivedOffers]);

  const tasksById = useMemo(() => {
    const map = new Map<string, TaskItem>();
    for (const t of tasks) map.set(t.id, t);
    return map;
  }, [tasks]);

  const myPostedTasks = useMemo(
    () => tasks.filter((t) => t.requesterUid === userProfile?.uid),
    [tasks, userProfile?.uid]
  );

  const filteredAvailableTasks = useMemo(() => {
    const q = browseSearch.trim().toLowerCase();
    return availableTasks.filter((task) => {
      if (browseCat !== 'all' && task.category !== browseCat) return false;
      if (!q) return true;
      return (
        task.title.toLowerCase().includes(q) ||
        task.description.toLowerCase().includes(q) ||
        task.pickupArea.toLowerCase().includes(q) ||
        task.dropoffArea.toLowerCase().includes(q) ||
        task.requesterName.toLowerCase().includes(q)
      );
    });
  }, [availableTasks, browseCat, browseSearch]);

  const filteredReceivedOffers = useMemo(() => {
    const base =
      selectedTaskFilter === 'all'
        ? receivedOffers
        : receivedOffers.filter((o) => o.taskId === selectedTaskFilter);

    return [...base].sort((a, b) => {
      if (sortBy === 'lowest_price') {
        return (a.counterAmountPkr || a.amountPkr) - (b.counterAmountPkr || b.amountPkr);
      }
      if (sortBy === 'highest_rating') {
        return (b.helperRating ?? 5) - (a.helperRating ?? 5);
      }
      return timestampToMs(b.createdAt) - timestampToMs(a.createdAt);
    });
  }, [receivedOffers, selectedTaskFilter, sortBy]);

  const filteredMyOffers = useMemo(() => {
    if (myOfferFilter === 'all') return myOffers;
    if (myOfferFilter === 'pending') {
      return myOffers.filter((o) => o.status === 'pending' || o.status === 'countered');
    }
    return myOffers.filter((o) => o.status === myOfferFilter);
  }, [myOffers, myOfferFilter]);

  if (!userProfile) {
    return (
      <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Sign in to manage Offers</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Browse available tasks posted across Lahore, send offers, compare helper prices, and track received bids.
        </p>
        <button
          type="button"
          onClick={onRequireSignIn}
          className="px-6 py-3 rounded-xl bg-[#0B5D4B] text-white text-sm font-semibold hover:bg-[#094A3B]"
        >
          Continue with Google
        </button>
      </div>
    );
  }

  const handleAccept = async (offer: TaskOffer) => {
    const task = tasksById.get(offer.taskId);
    if (!task) {
      setFeedback({ type: 'err', text: 'Task details could not be loaded. Try refreshing.' });
      return;
    }
    if (task.selectedHelperUid) {
      setFeedback({ type: 'err', text: 'A helper is already assigned to this task.' });
      return;
    }
    setBusyId(offer.id);
    setFeedback(null);
    try {
      const taskOffers = receivedOffers.filter((o) => o.taskId === task.id);
      await acceptOfferAndLockTask({ task, offer, allOffers: taskOffers });
      setFeedback({
        type: 'ok',
        text: `Accepted ${offer.helperName}'s offer! "${task.title}" is now Assigned.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to accept offer.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (offer: TaskOffer) => {
    const task = tasksById.get(offer.taskId);
    setBusyId(offer.id);
    setFeedback(null);
    try {
      await rejectTaskOffer({
        taskTitle: task?.title || offer.taskTitle || 'Lahore Task',
        offer,
      });
      setFeedback({
        type: 'ok',
        text: `Declined ${offer.helperName}'s offer. It remains in offer history.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to decline offer.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleWithdrawOwn = async (offer: TaskOffer) => {
    setBusyId(offer.id);
    setFeedback(null);
    try {
      await updateOwnOffer({
        taskId: offer.taskId,
        offerId: offer.id,
        status: 'withdrawn',
      });
      setFeedback({ type: 'ok', text: 'Your offer was withdrawn.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not withdraw offer.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Quick Cross-Role Actions */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-slate-900">Offers & Task Management</h1>
          <p className="text-sm text-slate-600">
            Browse active tasks from other members, send offers, compare received bids, and manage your posted tasks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onBrowseTasks}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-800 text-xs font-semibold hover:bg-slate-50"
          >
            Explore Map & Filters
          </button>
          <button
            type="button"
            onClick={onPostTask}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold hover:bg-[#094A3B]"
          >
            <Plus className="w-3.5 h-3.5" />
            Post a Task
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('browse')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold ${
              activeTab === 'browse'
                ? 'bg-white text-[#0B5D4B] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Available Tasks ({availableTasks.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('received')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
              activeTab === 'received'
                ? 'bg-white text-[#0B5D4B] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Received Offers ({receivedOffers.length})</span>
            {unseenReceivedCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold tabular-nums">
                {unseenReceivedCount} new
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('my_offers')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold ${
              activeTab === 'my_offers'
                ? 'bg-white text-[#0B5D4B] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            My Offers ({myOffers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('my_posted')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold ${
              activeTab === 'my_posted'
                ? 'bg-white text-[#0B5D4B] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            My Posted Tasks ({myPostedTasks.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB 0: AVAILABLE / BROWSE TASKS FROM OTHER USERS */}
      {activeTab === 'browse' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'citywide', 'university', 'overseas'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBrowseCat(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                    browseCat === cat
                      ? 'bg-[#0B5D4B] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={browseSearch}
              onChange={(e) => setBrowseSearch(e.target.value)}
              placeholder="Search title, area, or requester..."
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs w-full sm:w-64 focus:outline-none focus:border-[#0B5D4B]"
            />
          </div>

          {filteredAvailableTasks.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3">
              <p className="text-sm text-slate-600">
                No active tasks from other users match this filter right now. New tasks posted by community members appear here automatically in real time.
              </p>
              <button
                type="button"
                onClick={() => {
                  setBrowseCat('all');
                  setBrowseSearch('');
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Show All Categories
              </button>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {filteredAvailableTasks.map((task) => {
                const requester = usersById.get(task.requesterUid);
                const requesterName = requester?.displayName || task.requesterName;
                const existingOffer = myOfferByTaskId.get(task.id);
                const existingBadge = existingOffer ? OFFER_STATUS_BADGE[existingOffer.status] : null;

                return (
                  <div
                    key={task.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-[#0B5D4B]/45 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 text-slate-600 truncate">
                          <span className="font-semibold text-[#0B5D4B]">
                            {CATEGORY_LABEL[task.category]}
                          </span>
                          <span>·</span>
                          <span className="truncate">{task.subCategory}</span>
                        </div>
                        <span className="font-semibold text-slate-700 capitalize shrink-0">
                          {task.urgency}
                        </span>
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={() => onOpenTask(task.id)}
                          className="text-left text-base font-bold text-slate-900 hover:text-[#0B5D4B]"
                        >
                          {task.title}
                        </button>
                        <p className="text-sm text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                          {task.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                          <MapPin className="w-3.5 h-3.5 text-[#0B5D4B]" />
                          {task.pickupArea} → {task.dropoffArea}
                        </span>
                        {(task.scheduledDate || task.scheduledTime) && (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Calendar className="w-3.5 h-3.5" />
                            {task.scheduledDate || 'Flexible'}
                            {task.scheduledTime ? ` ${task.scheduledTime}` : ''}
                          </span>
                        )}
                      </div>

                      {/* Requester Profile Info + Offered Payment + Posted Date */}
                      <div className="p-3 rounded-xl bg-[#F8FAF9] border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {requester?.photoURL ? (
                            <img
                              src={requester.photoURL}
                              alt={requesterName}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B5D4B] flex items-center justify-center font-bold text-xs shrink-0">
                              {requesterName.slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => onOpenUserProfile(task.requesterUid)}
                                className="font-semibold text-slate-900 hover:text-[#0B5D4B] underline truncate"
                              >
                                {requesterName}
                              </button>
                              {task.requesterVerified && (
                                <ShieldCheck className="w-3.5 h-3.5 text-[#0B5D4B] shrink-0" />
                              )}
                              {typeof requester?.ratingAvg === 'number' && (
                                <span className="text-amber-700 font-semibold tabular-nums">
                                  ★ {requester.ratingAvg.toFixed(1)}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {requester?.area ? `${requester.area}, ${requester.city} · ` : ''}
                              Posted {formatOfferDate(task.createdAt)}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-base font-bold text-slate-900 font-mono-tabular">
                            {formatPkr(task.proposedAmountPkr)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {task.pricingMode === 'fixed' ? 'Fixed budget' : 'Open to offers'}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => onOpenTask(task.id)}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                      >
                        Open Details
                      </button>

                      {existingBadge ? (
                        <span
                          className={`px-3 py-1.5 rounded-full border text-xs font-semibold ${existingBadge.cls}`}
                        >
                          {existingBadge.label} ({formatPkr(existingOffer!.counterAmountPkr || existingOffer!.amountPkr)})
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSendOffer(task)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold hover:bg-[#094A3B]"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Send Offer
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 1: RECEIVED OFFERS */}
      {activeTab === 'received' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Filter by posted task"
                value={selectedTaskFilter}
                onChange={(e) => setSelectedTaskFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white max-w-xs"
              >
                <option value="all">All Posted Tasks ({receivedOffers.length} offers)</option>
                {myPostedTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>

              <select
                aria-label="Compare and sort offers"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                <option value="newest">Sort: Newest First</option>
                <option value="lowest_price">Compare: Lowest Price</option>
                <option value="highest_rating">Compare: Highest Helper Rating</option>
              </select>
            </div>

            <div className="text-xs text-slate-500">
              Pending offers:{' '}
              <span className="font-semibold text-slate-900 tabular-nums">
                {receivedOffers.filter((o) => o.status === 'pending' || o.status === 'countered').length}
              </span>
            </div>
          </div>

          {filteredReceivedOffers.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3">
              <p className="text-sm text-slate-600">
                No offers received yet. Once helpers bid on your posted tasks, you can compare prices, inspect their profiles, and accept or reject here.
              </p>
              <button
                type="button"
                onClick={onPostTask}
                className="px-5 py-2.5 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold"
              >
                Post a Task
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReceivedOffers.map((offer) => {
                const parentTask = tasksById.get(offer.taskId);
                const taskTitle = parentTask?.title || offer.taskTitle || 'Posted Task';
                const taskBudget = parentTask?.proposedAmountPkr;
                const effectivePrice = offer.counterAmountPkr || offer.amountPkr;
                const priceDiff =
                  typeof taskBudget === 'number' ? effectivePrice - taskBudget : null;
                const taskAssigned = Boolean(parentTask?.selectedHelperUid);
                const canAct =
                  !taskAssigned &&
                  (offer.status === 'pending' || offer.status === 'countered');
                const badge = OFFER_STATUS_BADGE[offer.status];

                return (
                  <div
                    key={offer.id}
                    className={`bg-white border rounded-2xl p-5 space-y-4 ${
                      offer.seenByOwner === false
                        ? 'border-amber-300 bg-amber-50/20'
                        : 'border-slate-200'
                    }`}
                  >
                    {/* Task context bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 text-xs">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="font-semibold text-[#0B5D4B]">
                          For Task:
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenTask(offer.taskId)}
                          className="font-semibold text-slate-900 hover:text-[#0B5D4B] underline truncate max-w-md"
                        >
                          {taskTitle}
                        </button>
                        {(parentTask?.pickupArea || offer.taskPickupArea) && (
                          <span className="text-slate-500 inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {parentTask?.pickupArea || offer.taskPickupArea} →{' '}
                            {parentTask?.dropoffArea || offer.taskDropoffArea}
                          </span>
                        )}
                      </div>
                      {parentTask && (
                        <span className="text-slate-500 font-medium">
                          Task Status: {getFriendlyTaskStatus(parentTask.status)}
                        </span>
                      )}
                    </div>

                    {/* Helper Info + Offered Price */}
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        {offer.helperPhotoURL ? (
                          <img
                            src={offer.helperPhotoURL}
                            alt={offer.helperName}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B5D4B] flex items-center justify-center font-bold text-sm shrink-0">
                            {offer.helperName.slice(0, 1).toUpperCase()}
                          </div>
                        )}

                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenUserProfile(offer.helperUid)}
                              className="text-sm font-bold text-slate-900 hover:text-[#0B5D4B] underline"
                            >
                              {offer.helperName}
                            </button>
                            {offer.helperVerified && (
                              <span className="inline-flex items-center gap-1 text-xs text-[#0B5D4B] font-medium">
                                <ShieldCheck className="w-3.5 h-3.5" /> Verified
                              </span>
                            )}
                            <span className="inline-flex items-center gap-0.5 text-xs text-amber-700 font-semibold tabular-nums">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                              {(offer.helperRating ?? 5).toFixed(1)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          </div>

                          {offer.message && (
                            <p className="text-sm text-slate-700 leading-relaxed">
                              &ldquo;{offer.message}&rdquo;
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                            {offer.expectedCompletionTime && (
                              <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                                <Clock className="w-3.5 h-3.5 text-[#0B5D4B]" />
                                Est: {offer.expectedCompletionTime}
                              </span>
                            )}
                            <span>
                              Submitted {formatRelativeTime(offer.createdAt)} ({formatOfferDate(offer.createdAt)})
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-lg font-bold text-slate-900 font-mono-tabular">
                          {formatPkr(effectivePrice)}
                        </div>
                        {typeof taskBudget === 'number' && (
                          <div className="text-xs text-slate-500 tabular-nums">
                            {priceDiff === 0
                              ? 'Matches your budget'
                              : priceDiff !== null && priceDiff < 0
                                ? `${formatPkr(Math.abs(priceDiff))} below budget`
                                : `${formatPkr(priceDiff || 0)} above budget`}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-2">
                        {canAct && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === offer.id}
                              onClick={() => void handleAccept(offer)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold hover:bg-[#094A3B] disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Accept Offer
                            </button>
                            <button
                              type="button"
                              disabled={busyId === offer.id}
                              onClick={() => void handleReject(offer)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 disabled:opacity-60"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenUserProfile(offer.helperUid)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50"
                        >
                          <UserIcon className="w-3.5 h-3.5" />
                          View Profile
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenTask(offer.taskId)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B5D4B] hover:underline"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Open Task & Chat
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MY OFFERS (HELPER SIDE) */}
      {activeTab === 'my_offers' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'pending', 'accepted', 'rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setMyOfferFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                    myOfferFilter === st
                      ? 'bg-[#0B5D4B] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onBrowseTasks}
              className="text-xs font-semibold text-[#0B5D4B] hover:underline"
            >
              Browse More Open Tasks →
            </button>
          </div>

          {filteredMyOffers.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3">
              <p className="text-sm text-slate-600">
                No offers in this view yet. Browse open Lahore tasks to submit your first offer.
              </p>
              <button
                type="button"
                onClick={onBrowseTasks}
                className="px-5 py-2.5 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold"
              >
                Browse Tasks
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredMyOffers.map((offer) => {
                const parentTask = tasksById.get(offer.taskId);
                const badge = OFFER_STATUS_BADGE[offer.status];
                return (
                  <div
                    key={offer.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                          {parentTask && (
                            <span className="text-xs text-slate-500">
                              Task Status: {getFriendlyTaskStatus(parentTask.status)}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenTask(offer.taskId)}
                          className="text-base font-bold text-slate-900 hover:text-[#0B5D4B] text-left"
                        >
                          {parentTask?.title || offer.taskTitle || 'Lahore Task'}
                        </button>
                        {(parentTask?.pickupArea || offer.taskPickupArea) && (
                          <div className="text-xs text-slate-500 inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#0B5D4B]" />
                            {parentTask?.pickupArea || offer.taskPickupArea} →{' '}
                            {parentTask?.dropoffArea || offer.taskDropoffArea}
                          </div>
                        )}
                      </div>

                      <div className="text-right">
                        <div className="text-lg font-bold text-slate-900 font-mono-tabular">
                          {formatPkr(offer.counterAmountPkr || offer.amountPkr)}
                        </div>
                        {offer.counterAmountPkr && (
                          <div className="text-xs text-sky-700">
                            Counter from {formatPkr(offer.amountPkr)}
                          </div>
                        )}
                      </div>
                    </div>

                    {offer.message && (
                      <p className="text-xs text-slate-600 bg-[#F8FAF9] border border-slate-200 rounded-xl p-3">
                        Your note: {offer.message}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                      <div className="flex flex-wrap items-center gap-3 text-slate-500">
                        {offer.expectedCompletionTime && (
                          <span>Est: {offer.expectedCompletionTime}</span>
                        )}
                        <span>Sent {formatRelativeTime(offer.createdAt)}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        {(offer.status === 'pending' || offer.status === 'countered') && (
                          <button
                            type="button"
                            disabled={busyId === offer.id}
                            onClick={() => void handleWithdrawOwn(offer)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium"
                          >
                            Withdraw
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenTask(offer.taskId)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#0B5D4B] text-white font-semibold hover:bg-[#094A3B]"
                        >
                          {offer.status === 'accepted' ? 'Track & Check-In' : 'Open Task'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MY POSTED TASKS (WITH PER-TASK OFFERS & PROGRESS) */}
      {activeTab === 'my_posted' && (
        <div className="space-y-4">
          {myPostedTasks.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3">
              <p className="text-sm text-slate-600">You have not posted any tasks yet.</p>
              <button
                type="button"
                onClick={onPostTask}
                className="px-5 py-2.5 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold"
              >
                Post Your First Task
              </button>
            </div>
          ) : (
            myPostedTasks.map((task) => {
              const taskOffers = receivedOffers.filter((o) => o.taskId === task.id);
              const pendingOffers = taskOffers.filter(
                (o) => o.status === 'pending' || o.status === 'countered'
              );
              const friendlyStatus = getFriendlyTaskStatus(task.status);

              return (
                <div
                  key={task.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-[#0B5D4B] uppercase">
                          {task.category}
                        </span>
                        <span>·</span>
                        <span className="font-semibold text-slate-800">{friendlyStatus}</span>
                        <span>·</span>
                        <span className="text-slate-500">
                          {taskOffers.length} total offer{taskOffers.length === 1 ? '' : 's'}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900">{task.title}</h3>
                      <p className="text-xs text-slate-500">
                        {task.pickupArea} → {task.dropoffArea} · Budget{' '}
                        <span className="font-mono-tabular font-semibold text-slate-900">
                          {formatPkr(task.agreedAmountPkr || task.proposedAmountPkr)}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {['helper_selected', 'confirmed', 'in_progress'].includes(task.status) && (
                        <button
                          type="button"
                          onClick={() => void updateTaskFields(task.id, { status: 'completed' })}
                          className="px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                        >
                          Mark Completed
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenTask(task.id)}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-800 text-xs font-semibold hover:bg-slate-50"
                      >
                        {task.status === 'completed' ? 'Leave Rating / Details' : 'Manage Task'}
                      </button>
                    </div>
                  </div>

                  {task.selectedHelperName && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2">
                      <span>
                        Assigned Helper: <strong>{task.selectedHelperName}</strong> (Further offers closed)
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenTask(task.id)}
                        className="font-semibold underline"
                      >
                        Open Progress & Chat
                      </button>
                    </div>
                  )}

                  {taskOffers.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <div className="text-xs font-semibold text-slate-700">
                        Offers on this task ({pendingOffers.length} active)
                      </div>
                      <div className="divide-y divide-slate-100">
                        {taskOffers.map((offer) => {
                          const badge = OFFER_STATUS_BADGE[offer.status];
                          const canAct =
                            !task.selectedHelperUid &&
                            (offer.status === 'pending' || offer.status === 'countered');
                          return (
                            <div
                              key={offer.id}
                              className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onOpenUserProfile(offer.helperUid)}
                                  className="font-semibold text-slate-900 hover:text-[#0B5D4B] underline"
                                >
                                  {offer.helperName}
                                </button>
                                <span className="font-mono-tabular font-bold text-slate-900">
                                  {formatPkr(offer.counterAmountPkr || offer.amountPkr)}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${badge.cls}`}
                                >
                                  {badge.label}
                                </span>
                                {offer.expectedCompletionTime && (
                                  <span className="text-slate-500">
                                    · {offer.expectedCompletionTime}
                                  </span>
                                )}
                              </div>

                              {canAct && (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busyId === offer.id}
                                    onClick={() => void handleAccept(offer)}
                                    className="px-3 py-1 rounded-lg bg-[#0B5D4B] text-white font-semibold"
                                  >
                                    Accept
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === offer.id}
                                    onClick={() => void handleReject(offer)}
                                    className="px-2.5 py-1 rounded-lg border border-red-200 text-red-700 font-semibold"
                                  >
                                    Reject
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
