import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Check, Database, ShieldAlert, X } from 'lucide-react';
import { formatPkr } from '../constants/lahoreData';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  adminApproveCnic,
  adminSeedLahoreSampleData,
  adminToggleUserSuspension,
  adminUpdateReport,
  formatRelativeTime,
  makeId,
  timestampToMs,
  updateTaskFields,
} from '../services/firestoreService';
import {
  AuditLogEntry,
  PaymentTransaction,
  SafetyReport,
  TaskItem,
  University,
  UserPrivateInfo,
  UserProfile,
} from '../types';

interface AdminDashboardProps {
  adminProfile: UserProfile;
  tasks: TaskItem[];
  universities: University[];
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  adminProfile,
  tasks,
  universities,
}) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [privateMap, setPrivateMap] = useState<Record<string, UserPrivateInfo>>({});
  const [reports, setReports] = useState<SafetyReport[]>([]);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [tab, setTab] = useState<'overview' | 'verifications' | 'tasks' | 'reports' | 'universities' | 'audit'>('overview');
  const [search, setSearch] = useState('');
  const [newUniName, setNewUniName] = useState('');
  const [newUniShort, setNewUniShort] = useState('');
  const [newUniDomain, setNewUniDomain] = useState('');
  const [newUniArea, setNewUniArea] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      async (snap) => {
        const list = snap.docs.map((d) => d.data() as UserProfile);
        setUsers(list);
        const pMap: Record<string, UserPrivateInfo> = {};
        await Promise.all(
          list.slice(0, 30).map(async (u) => {
            if (u.uid.startsWith('demo_')) return;
            try {
              const pSnap = await getDoc(doc(db, 'users', u.uid, 'private', 'info'));
              if (pSnap.exists()) {
                pMap[u.uid] = pSnap.data() as UserPrivateInfo;
              }
            } catch {
              // ignore non-admin or missing
            }
          })
        );
        setPrivateMap(pMap);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    const unsubReports = onSnapshot(
      collection(db, 'reports'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as SafetyReport)
          .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
        setReports(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
    );

    const unsubTx = onSnapshot(
      collection(db, 'transactions'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as PaymentTransaction)
          .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
        setTransactions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
    );

    const unsubLogs = onSnapshot(
      collection(db, 'auditLogs'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as AuditLogEntry)
          .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
        setAuditLogs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'auditLogs')
    );

    return () => {
      unsubUsers();
      unsubReports();
      unsubTx();
      unsubLogs();
    };
  }, []);

  if (adminProfile.role !== 'admin') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
        Role-based admin access required.
      </div>
    );
  }

  const verifiedUsers = users.filter((u) => u.verificationLevel !== 'unverified' && u.verificationLevel !== 'basic');
  const activeHelpers = users.filter((u) => u.helperAvailable);
  const completedTasks = tasks.filter((t) => ['completed', 'payment_released', 'closed'].includes(t.status));
  const cancelledTasks = tasks.filter((t) => t.status === 'cancelled');
  const disputedTasks = tasks.filter((t) => t.status === 'disputed');
  const platformRevenue = transactions
    .filter((t) => t.status === 'sandbox_released')
    .reduce((sum, t) => sum + t.platformFeePkr, 0);

  const pendingCnicUsers = users.filter((u) => privateMap[u.uid]?.cnicStatus === 'pending');

  const handleAddUniversity = async () => {
    if (!newUniName.trim() || !newUniShort.trim() || !newUniDomain.trim()) return;
    setBusy(true);
    try {
      const id = makeId('uni');
      await setDoc(doc(db, 'universities', id), {
        id,
        name: newUniName.trim(),
        shortName: newUniShort.trim(),
        domain: newUniDomain.trim(),
        campusArea: newUniArea.trim() || 'Lahore',
        lat: 31.5102,
        lng: 74.3441,
        radiusKm: 2.0,
        departments: ['Main Campus Block', 'Central Library'],
        gates: ['Main Gate'],
        active: true,
        createdAt: serverTimestamp(),
      });
      setNewUniName('');
      setNewUniShort('');
      setNewUniDomain('');
      setNewUniArea('');
      setNotice('University added to verified campus catalog.');
    } finally {
      setBusy(false);
    }
  };

  const filteredTasks = tasks.filter(
    (t) =>
      !search.trim() ||
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      t.pickupArea.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Madadgaaar Admin Console</h1>
          <p className="text-xs text-slate-500">
            Role-based moderation, CNIC verification queue, university governance, and audit logs
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await adminSeedLahoreSampleData(adminProfile.uid);
              setNotice('Sample Lahore tasks, helpers, and universities synced to Firestore.');
            } finally {
              setBusy(false);
            }
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold hover:bg-[#094A3B]"
        >
          <Database className="w-4 h-4" />
          Seed Lahore Sample Data
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          {notice}
        </div>
      )}

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Users', val: users.length },
          { label: 'Verified (CNIC / Student)', val: verifiedUsers.length },
          { label: 'Active Helpers', val: activeHelpers.length },
          { label: 'Total Tasks', val: tasks.length },
          { label: 'Completed Tasks', val: completedTasks.length },
          { label: 'Cancelled Tasks', val: cancelledTasks.length },
          { label: 'Disputed Tasks', val: disputedTasks.length },
          { label: 'Sandbox Platform Fees', val: formatPkr(platformRevenue) },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-2xl p-4">
            <div className="text-xs text-slate-500">{kpi.label}</div>
            <div className="text-xl font-bold text-slate-900 font-mono-tabular mt-1">{kpi.val}</div>
          </div>
        ))}
      </div>

      {/* Admin Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl overflow-x-auto">
        {(
          [
            { id: 'overview', label: 'Users & Accounts' },
            { id: 'verifications', label: `CNIC Queue (${pendingCnicUsers.length})` },
            { id: 'tasks', label: 'Task Moderation' },
            { id: 'reports', label: `Reports (${reports.length})` },
            { id: 'universities', label: 'Universities' },
            { id: 'audit', label: 'Audit Logs' },
          ] as { id: typeof tab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
              tab === t.id ? 'bg-white text-[#0B5D4B] shadow-sm' : 'text-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-slate-900">Registered Accounts</span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search users or tasks..."
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
            />
          </div>
          <div className="divide-y divide-slate-100">
            {users
              .filter(
                (u) =>
                  !search.trim() ||
                  u.displayName.toLowerCase().includes(search.toLowerCase()) ||
                  u.area.toLowerCase().includes(search.toLowerCase())
              )
              .map((u) => (
                <div key={u.uid} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {u.displayName} {u.role === 'admin' ? '· Admin' : ''}
                    </div>
                    <div className="text-slate-500">
                      {u.area}, {u.city} · {u.verificationLevel} ·{' '}
                      {u.suspended ? 'Suspended' : 'Active'}
                    </div>
                  </div>
                  {u.role !== 'admin' && !u.uid.startsWith('demo_') && (
                    <button
                      type="button"
                      onClick={() =>
                        void adminToggleUserSuspension(adminProfile.uid, u.uid, !u.suspended)
                      }
                      className={`px-3 py-1.5 rounded-lg border font-medium ${
                        u.suspended
                          ? 'border-emerald-200 text-emerald-700'
                          : 'border-red-200 text-red-700'
                      }`}
                    >
                      {u.suspended ? 'Reinstate' : 'Suspend'}
                    </button>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {tab === 'verifications' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Pending CNIC Verification Requests</h3>
          {pendingCnicUsers.length === 0 ? (
            <p className="text-xs text-slate-500">No pending CNIC submissions.</p>
          ) : (
            pendingCnicUsers.map((u) => (
              <div
                key={u.uid}
                className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-slate-900">{u.displayName}</div>
                  <div className="text-slate-600 font-mono-tabular">
                    Masked CNIC: {privateMap[u.uid]?.cnicMasked || 'N/A'} · Area: {u.area}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void adminApproveCnic(adminProfile.uid, u.uid, true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B5D4B] text-white font-semibold"
                  >
                    <Check className="w-3.5 h-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void adminApproveCnic(adminProfile.uid, u.uid, false)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-700 font-semibold"
                  >
                    <X className="w-3.5 h-3.5" /> Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'tasks' && (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {filteredTasks.map((t) => (
            <div key={t.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-semibold text-slate-900">{t.title}</div>
                <div className="text-slate-500">
                  {t.category} · {t.pickupArea} → {t.dropoffArea} · {t.status} ·{' '}
                  {formatPkr(t.agreedAmountPkr || t.proposedAmountPkr)}
                </div>
              </div>
              {t.status !== 'cancelled' && (
                <button
                  type="button"
                  onClick={() => void updateTaskFields(t.id, { status: 'cancelled' })}
                  className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 font-medium"
                >
                  Close / Moderate
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'reports' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          {reports.length === 0 ? (
            <p className="text-xs text-slate-500">No active safety reports or disputes.</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-amber-700" />
                    {r.reason} ({r.category})
                  </span>
                  <span className="capitalize font-medium text-slate-600">{r.status}</span>
                </div>
                <p className="text-slate-600">{r.details}</p>
                {r.status === 'open' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void adminUpdateReport(adminProfile.uid, r.id, 'resolved', 'Reviewed and resolved by Admin')
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#0B5D4B] text-white font-medium"
                    >
                      Mark Resolved
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void adminUpdateReport(adminProfile.uid, r.id, 'dismissed', 'Closed after review')
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-medium"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'universities' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Add Verified Lahore University</h3>
            <div className="grid sm:grid-cols-4 gap-3">
              <input
                type="text"
                value={newUniName}
                onChange={(e) => setNewUniName(e.target.value)}
                placeholder="Full university name"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={newUniShort}
                onChange={(e) => setNewUniShort(e.target.value)}
                placeholder="Short name (e.g. GCU)"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={newUniDomain}
                onChange={(e) => setNewUniDomain(e.target.value)}
                placeholder="Domain (gcu.edu.pk)"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={newUniArea}
                onChange={(e) => setNewUniArea(e.target.value)}
                placeholder="Campus Area"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAddUniversity()}
              className="px-4 py-2 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold"
            >
              Add University
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
            {universities.map((u) => (
              <div key={u.id} className="p-4 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-slate-900">
                    {u.shortName} — {u.name}
                  </div>
                  <div className="text-slate-500">
                    {u.domain} · {u.campusArea} · Radius {u.radiusKm} km
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void updateDoc(doc(db, 'universities', u.id), { active: !u.active })
                  }
                  className="px-3 py-1.5 rounded-lg border border-slate-200 font-medium"
                >
                  {u.active ? 'Active' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {auditLogs.length === 0 ? (
            <div className="p-5 text-xs text-slate-500">No admin audit events recorded yet.</div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="p-4 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{log.action}</div>
                  <div className="text-slate-600">{log.summary}</div>
                </div>
                <div className="text-slate-400">{formatRelativeTime(log.createdAt)}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
