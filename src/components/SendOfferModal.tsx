import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, MapPin, X } from 'lucide-react';
import { formatPkr } from '../constants/lahoreData';
import { submitTaskOffer } from '../services/firestoreService';
import { BLUEPRINT_LIMITS, TaskItem, UserProfile } from '../types';

interface SendOfferModalProps {
  task: TaskItem | null;
  userProfile: UserProfile | null;
  onClose: () => void;
  onRequireSignIn: () => void;
  onSubmitted: (taskId: string) => void;
}

const COMPLETION_TIME_PRESETS = [
  'Within 30 mins',
  'Within 1 hour',
  'Within 2-3 hours',
  'Today by evening',
];

export const SendOfferModal: React.FC<SendOfferModalProps> = ({
  task,
  userProfile,
  onClose,
  onRequireSignIn,
  onSubmitted,
}) => {
  const [amountPkr, setAmountPkr] = useState<number>(500);
  const [expectedCompletionTime, setExpectedCompletionTime] = useState<string>('Within 1 hour');
  const [message, setMessage] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!task) return;
    setAmountPkr(Math.max(BLUEPRINT_LIMITS.MIN_OFFER_PKR, task.proposedAmountPkr || 500));
    setExpectedCompletionTime(
      task.urgency === 'urgent' ? 'Within 30 mins' : 'Within 1 hour'
    );
    setMessage('');
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [task?.id]);

  if (!task) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!userProfile) {
      onRequireSignIn();
      return;
    }
    if (task.requesterUid === userProfile.uid) {
      setErrorMsg('You cannot submit an offer on your own posted task.');
      return;
    }
    if (task.requesterUid.startsWith('demo_')) {
      setErrorMsg(
        'This is a preview sample task. Post a live task or select a real community task to send a live offer.'
      );
      return;
    }
    if (!expectedCompletionTime.trim()) {
      setErrorMsg('Please specify your expected completion time.');
      return;
    }
    if (amountPkr < BLUEPRINT_LIMITS.MIN_OFFER_PKR || amountPkr > BLUEPRINT_LIMITS.MAX_AMOUNT_PKR) {
      setErrorMsg(
        `Offer amount must be between PKR ${BLUEPRINT_LIMITS.MIN_OFFER_PKR} and PKR ${BLUEPRINT_LIMITS.MAX_AMOUNT_PKR.toLocaleString('en-PK')}.`
      );
      return;
    }

    setBusy(true);
    try {
      await submitTaskOffer({
        task,
        helper: userProfile,
        amountPkr,
        message,
        expectedCompletionTime,
      });
      setSuccessMsg('Offer sent! The task owner has been notified.');
      setTimeout(() => {
        onSubmitted(task.id);
      }, 700);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit offer.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#0B5D4B] uppercase">Send Helper Offer</div>
            <h2 className="text-lg font-bold text-slate-900 truncate">{task.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close offer modal"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-5">
          <div className="p-4 rounded-2xl bg-[#F8FAF9] border border-slate-200 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                <MapPin className="w-3.5 h-3.5 text-[#0B5D4B]" />
                {task.pickupArea} → {task.dropoffArea}
              </span>
              <span className="font-mono-tabular font-bold text-slate-900">
                Budget: {formatPkr(task.proposedAmountPkr)}
              </span>
            </div>
            {(task.scheduledDate || task.scheduledTime) && (
              <div className="flex items-center gap-1.5 text-slate-600">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  Deadline / Schedule: {task.scheduledDate || 'Flexible'}{' '}
                  {task.scheduledTime ? `at ${task.scheduledTime}` : ''}
                </span>
              </div>
            )}
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-800">
              Proposed Price (PKR)
            </span>
            <input
              type="number"
              required
              min={BLUEPRINT_LIMITS.MIN_OFFER_PKR}
              max={BLUEPRINT_LIMITS.MAX_AMOUNT_PKR}
              value={amountPkr}
              onChange={(e) => setAmountPkr(Number(e.target.value) || 0)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono-tabular focus:outline-none focus:border-[#0B5D4B]"
            />
          </label>

          <div className="space-y-1.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-800">
                Expected Completion Time
              </span>
              <input
                type="text"
                required
                maxLength={80}
                value={expectedCompletionTime}
                onChange={(e) => setExpectedCompletionTime(e.target.value)}
                placeholder="e.g., Within 45 mins or Today by 6:00 PM"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0B5D4B]"
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {COMPLETION_TIME_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setExpectedCompletionTime(preset)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                    expectedCompletionTime === preset
                      ? 'border-[#0B5D4B] bg-emerald-50 text-[#0B5D4B]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-800">
              Short Message to Task Owner
            </span>
            <textarea
              rows={3}
              maxLength={BLUEPRINT_LIMITS.OFFER_MESSAGE_MAX}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share your nearby location in Lahore, experience, or how quickly you can start..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0B5D4B]"
            />
          </label>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold hover:bg-[#094A3B] disabled:opacity-60"
            >
              {busy ? 'Sending Offer...' : `Send Offer (${formatPkr(amountPkr)})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
