import React from 'react';
import { ArrowRight, Calendar, CheckCircle2, Clock, MapPin, Send, Shield, User as UserIcon } from 'lucide-react';
import { formatPkr } from '../constants/lahoreData';
import { formatRelativeTime, timestampToMs } from '../services/firestoreService';
import { TaskItem, TaskOffer, UserProfile } from '../types';

interface TaskCardProps {
  task: TaskItem;
  onOpen: (task: TaskItem) => void;
  distanceFromUserKm?: number;
  canSendOffer?: boolean;
  existingOffer?: TaskOffer;
  offerCount?: number;
  requesterProfile?: UserProfile;
  onOpenRequesterProfile?: (uid: string) => void;
  onSendOffer?: (task: TaskItem) => void;
}

const STATUS_LABEL: Record<TaskItem['status'], string> = {
  draft: 'Draft',
  open: 'Open',
  offers_received: 'Open · Offers received',
  negotiating: 'Open · Negotiating',
  helper_selected: 'Assigned',
  confirmed: 'Assigned',
  in_progress: 'In Progress',
  completed: 'Completed',
  payment_released: 'Completed (Paid)',
  closed: 'Completed',
  cancelled: 'Cancelled',
  disputed: 'Disputed',
  refunded: 'Refunded',
};

const OFFER_STATUS_BADGE: Record<TaskOffer['status'], { label: string; cls: string }> = {
  pending: { label: 'Offer: Pending', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  countered: { label: 'Offer: Countered', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  accepted: { label: 'Offer: Accepted', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  rejected: { label: 'Offer: Rejected', cls: 'bg-red-50 text-red-700 border-red-200' },
  withdrawn: { label: 'Offer: Withdrawn', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const CATEGORY_LABEL: Record<TaskItem['category'], string> = {
  citywide: 'Citywide Lahore',
  university: 'University Campus',
  overseas: 'Overseas Family Care',
};

function formatPostedDate(val: unknown): string {
  const ms = timestampToMs(val);
  if (!ms) return 'Just now';
  return `${formatRelativeTime(val)} (${new Date(ms).toLocaleDateString('en-PK', {
    month: 'short',
    day: 'numeric',
  })})`;
}

export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  onOpen,
  distanceFromUserKm,
  canSendOffer,
  existingOffer,
  offerCount,
  requesterProfile,
  onOpenRequesterProfile,
  onSendOffer,
}) => {
  const displayPrice = task.agreedAmountPkr || task.proposedAmountPkr;
  const urgencyText =
    task.urgency === 'urgent'
      ? 'Urgent'
      : task.urgency === 'today'
      ? 'Today'
      : 'Flexible';

  const isAssigned = Boolean(task.selectedHelperUid);
  const existingBadge = existingOffer ? OFFER_STATUS_BADGE[existingOffer.status] : null;
  const requesterName = requesterProfile?.displayName || task.requesterName;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(task)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(task);
        }
      }}
      className="w-full text-left bg-white border border-slate-200 hover:border-[#0B5D4B]/45 rounded-2xl p-5 transition-colors group flex flex-col justify-between gap-4 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0B5D4B]/30"
    >
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-1.5 truncate">
            <span className="font-medium text-slate-700">{CATEGORY_LABEL[task.category]}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{task.subCategory}</span>
          </div>
          <span
            className={`shrink-0 font-medium ${
              task.urgency === 'urgent' ? 'text-amber-700' : 'text-slate-600'
            }`}
          >
            {urgencyText}
          </span>
        </div>

        <h3 className="text-base font-semibold text-slate-900 group-hover:text-[#0B5D4B] transition-colors line-clamp-2">
          {task.title}
        </h3>

        <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">{task.description}</p>
      </div>

      <div className="space-y-3 pt-2 border-t border-slate-100">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1 font-medium text-slate-800">
            <MapPin className="w-3.5 h-3.5 text-[#0B5D4B] shrink-0" />
            {task.pickupArea} → {task.dropoffArea}
          </span>
          {typeof task.distanceKm === 'number' && task.distanceKm > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{task.distanceKm} km route</span>
            </>
          )}
          {typeof distanceFromUserKm === 'number' && distanceFromUserKm > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums text-[#0B5D4B]">{distanceFromUserKm} km away</span>
            </>
          )}
          {(task.scheduledDate || task.scheduledTime) && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Calendar className="w-3 h-3" />
                {task.scheduledDate || 'Scheduled'}
                {task.scheduledTime ? ` ${task.scheduledTime}` : ''}
              </span>
            </>
          )}
        </div>

        {/* Requester Profile & Posted Date Row */}
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenRequesterProfile?.(task.requesterUid);
            }}
            className="inline-flex items-center gap-1.5 text-slate-700 hover:text-[#0B5D4B] font-medium truncate"
          >
            {requesterProfile?.photoURL ? (
              <img
                src={requesterProfile.photoURL}
                alt={requesterName}
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <UserIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
            <span className="truncate">{requesterName}</span>
            {typeof requesterProfile?.ratingAvg === 'number' && (
              <span className="text-amber-700 font-semibold tabular-nums shrink-0">
                ★ {requesterProfile.ratingAvg.toFixed(1)}
              </span>
            )}
          </button>

          <span className="inline-flex items-center gap-1 shrink-0">
            <Clock className="w-3.5 h-3.5" />
            {formatPostedDate(task.createdAt)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-base font-bold text-slate-900 font-mono-tabular">
              {formatPkr(displayPrice)}
            </div>
            <div className="text-xs text-slate-500">
              {task.pricingMode === 'fixed' ? 'Fixed budget' : 'Open to offers'} ·{' '}
              {STATUS_LABEL[task.status]}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            {task.requesterVerified && (
              <span className="inline-flex items-center gap-1 text-[#0B5D4B] font-medium">
                {task.category === 'overseas' ? (
                  <Shield className="w-3.5 h-3.5" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                Verified
              </span>
            )}
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0B5D4B] group-hover:translate-x-0.5 transition-all" />
          </div>
        </div>

        {(canSendOffer || existingBadge || (typeof offerCount === 'number' && offerCount > 0) || isAssigned) && (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              {existingBadge && (
                <span className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold ${existingBadge.cls}`}>
                  {existingBadge.label} ({formatPkr(existingOffer!.counterAmountPkr || existingOffer!.amountPkr)})
                </span>
              )}
              {typeof offerCount === 'number' && offerCount > 0 && (
                <span className="text-xs font-semibold text-[#0B5D4B]">
                  {offerCount} offer{offerCount === 1 ? '' : 's'} received
                </span>
              )}
              {!existingBadge && isAssigned && (
                <span className="text-xs font-medium text-slate-500">
                  Assigned {task.selectedHelperName ? `to ${task.selectedHelperName}` : '· Offers closed'}
                </span>
              )}
            </div>

            {canSendOffer && onSendOffer && !existingOffer && !isAssigned && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSendOffer(task);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold hover:bg-[#094A3B] transition-colors shrink-0"
              >
                <Send className="w-3 h-3" />
                Send Offer
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
