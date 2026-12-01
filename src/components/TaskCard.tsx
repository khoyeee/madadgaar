import React from 'react';
import { ArrowRight, CheckCircle2, Clock, MapPin, Shield } from 'lucide-react';
import { formatPkr } from '../constants/lahoreData';
import { formatRelativeTime } from '../services/firestoreService';
import { TaskItem } from '../types';

interface TaskCardProps {
  task: TaskItem;
  onOpen: (task: TaskItem) => void;
  distanceFromUserKm?: number;
}

const STATUS_LABEL: Record<TaskItem['status'], string> = {
  draft: 'Draft',
  open: 'Open for offers',
  offers_received: 'Offers received',
  negotiating: 'Negotiating',
  helper_selected: 'Helper selected',
  confirmed: 'Confirmed',
  in_progress: 'In progress',
  completed: 'Completed',
  payment_released: 'Paid (Sandbox)',
  closed: 'Closed',
  cancelled: 'Cancelled',
  disputed: 'Disputed',
  refunded: 'Refunded',
};

const CATEGORY_LABEL: Record<TaskItem['category'], string> = {
  citywide: 'Citywide Lahore',
  university: 'University Campus',
  overseas: 'Overseas Family Care',
};

export const TaskCard: React.FC<TaskCardProps> = ({ task, onOpen, distanceFromUserKm }) => {
  const displayPrice = task.agreedAmountPkr || task.proposedAmountPkr;
  const urgencyText =
    task.urgency === 'urgent'
      ? 'Urgent'
      : task.urgency === 'today'
      ? 'Today'
      : 'Flexible';

  return (
    <button
      type="button"
      onClick={() => onOpen(task)}
      className="w-full text-left bg-white border border-slate-200 hover:border-[#0B5D4B]/45 rounded-2xl p-5 transition-colors group flex flex-col justify-between gap-4"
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
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-base font-bold text-slate-900 font-mono-tabular">
              {formatPkr(displayPrice)}
            </div>
            <div className="text-xs text-slate-500">
              {task.pricingMode === 'fixed' ? 'Fixed price' : 'Open to offers'} ·{' '}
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
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {formatRelativeTime(task.createdAt)}
            </span>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0B5D4B] group-hover:translate-x-0.5 transition-all" />
          </div>
        </div>
      </div>
    </button>
  );
};
