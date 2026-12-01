import React, { useState } from 'react';
import {
  CheckCircle2,
  Globe2,
  GraduationCap,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  CANONICAL_UNIVERSITIES,
  LAHORE_AREAS,
  formatPkr,
} from '../constants/lahoreData';
import { PAYMENT_GATEWAYS } from '../lib/paymentAdapter';
import {
  deleteFamilyProfile,
  saveFamilyProfile,
  submitSafetyReport,
  updateUserPrivateInfo,
  updateUserProfile,
  verifyUniversityStudent,
} from '../services/firestoreService';
import {
  FamilyProfile,
  Language,
  PaymentGatewayId,
  PaymentTransaction,
  TaskItem,
  University,
  UserPrivateInfo,
  UserProfile,
} from '../types';

interface ProfileAndVerificationProps {
  section: 'profile' | 'verification' | 'earnings' | 'safety' | 'settings' | 'privacy';
  userProfile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  universities: University[];
  familyProfiles: FamilyProfile[];
  transactions: PaymentTransaction[];
  myTasks: TaskItem[];
  language: Language;
  onToggleLanguage: () => void;
  onSignOut: () => Promise<void>;
  onRequireSignIn: () => void;
  onSelectSection: (
    sec: 'profile' | 'verification' | 'earnings' | 'safety' | 'settings' | 'privacy'
  ) => void;
}

export const ProfileAndVerification: React.FC<ProfileAndVerificationProps> = ({
  section,
  userProfile,
  privateInfo,
  universities,
  familyProfiles,
  transactions,
  myTasks,
  language,
  onToggleLanguage,
  onSignOut,
  onRequireSignIn,
  onSelectSection,
}) => {
  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [bio, setBio] = useState(userProfile?.bio || '');
  const [area, setArea] = useState(userProfile?.area || LAHORE_AREAS[0].name);
  const [accountMode, setAccountMode] = useState<UserProfile['accountMode']>(
    userProfile?.accountMode || 'both'
  );
  const [helperAvailable, setHelperAvailable] = useState(userProfile?.helperAvailable ?? true);
  const [workingRadiusKm, setWorkingRadiusKm] = useState(userProfile?.workingRadiusKm ?? 8);

  // Verification states
  const [phoneInput, setPhoneInput] = useState(privateInfo?.phone || '+92 300 0000000');
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [cnicInput, setCnicInput] = useState('');
  const uniList = universities.length ? universities : (CANONICAL_UNIVERSITIES as University[]);
  const [selectedUniId, setSelectedUniId] = useState(userProfile?.universityId || uniList[0].id);
  const [uniEmail, setUniEmail] = useState(privateInfo?.universityEmail || '');
  const [studentId, setStudentId] = useState(privateInfo?.studentIdNumber || '');
  const [department, setDepartment] = useState(
    userProfile?.department || uniList[0].departments?.[0] || ''
  );

  // Family Profile Form
  const [famName, setFamName] = useState('');
  const [famRel, setFamRel] = useState('Parents');
  const [famArea, setFamArea] = useState(LAHORE_AREAS[1].name);
  const [famAddr, setFamAddr] = useState('');
  const [famEmgName, setFamEmgName] = useState('');
  const [famEmgPhone, setFamEmgPhone] = useState('');

  // Safety Support Form
  const [supportReason, setSupportReason] = useState('');
  const [supportDetails, setSupportDetails] = useState('');

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!userProfile) {
    return (
      <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Sign in to manage your Madadgaaar account</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Access CNIC and University verification, saved family profiles, earnings in PKR, and privacy controls.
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

  const earnedTransactions = transactions.filter((tx) => tx.payeeUid === userProfile.uid);
  const totalEarnedPkr = earnedTransactions
    .filter((tx) => tx.status === 'sandbox_released')
    .reduce((sum, tx) => sum + tx.netPayoutPkr, 0);
  const pendingPayoutPkr = earnedTransactions
    .filter((tx) => tx.status === 'sandbox_authorized')
    .reduce((sum, tx) => sum + tx.netPayoutPkr, 0);

  const selectedUni = uniList.find((u) => u.id === selectedUniId) || uniList[0];

  const handleSaveProfile = async () => {
    setBusy(true);
    setStatusMsg(null);
    setErrMsg(null);
    try {
      const areaObj = LAHORE_AREAS.find((a) => a.name === area);
      await updateUserProfile(userProfile.uid, {
        displayName: displayName || userProfile.displayName,
        bio,
        area,
        accountMode,
        helperAvailable,
        workingRadiusKm,
        lat: areaObj?.lat,
        lng: areaObj?.lng,
      });
      setStatusMsg('Profile updated.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySandboxOtp = async () => {
    if (otpCode.trim() !== '123456') {
      setErrMsg('In sandbox mode, enter test OTP code 123456 (real SMS OTP requires a live SMS provider).');
      return;
    }
    setBusy(true);
    setErrMsg(null);
    try {
      await updateUserPrivateInfo(userProfile.uid, {
        phone: phoneInput.trim(),
        phoneVerified: true,
      });
      setStatusMsg('Phone verified in sandbox mode.');
      setOtpRequested(false);
      setOtpCode('');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Phone update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitCnic = async () => {
    const digits = cnicInput.replace(/\D/g, '');
    if (digits.length !== 13) {
      setErrMsg('Please enter a valid 13-digit CNIC number (never shown publicly).');
      return;
    }
    const masked = `${digits.slice(0, 5)}-*******-${digits.slice(12)}`;
    setBusy(true);
    setErrMsg(null);
    try {
      await updateUserPrivateInfo(userProfile.uid, {
        cnicMasked: masked,
        cnicStatus: 'pending',
      });
      setCnicInput('');
      setStatusMsg('CNIC submitted for admin verification. Only the masked reference is stored.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'CNIC submission failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyStudent = async () => {
    if (!uniEmail.includes('@') || !studentId.trim()) {
      setErrMsg('Enter your university email and student ID number.');
      return;
    }
    setBusy(true);
    setErrMsg(null);
    try {
      await verifyUniversityStudent({
        uid: userProfile.uid,
        university: selectedUni,
        universityEmail: uniEmail,
        studentIdNumber: studentId,
        department: department || selectedUni.departments?.[0] || 'General',
      });
      setStatusMsg(`Verified for ${selectedUni.shortName} Campus Marketplace.`);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'University verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddFamily = async () => {
    if (!famName.trim() || !famAddr.trim() || !famEmgName.trim() || !famEmgPhone.trim()) {
      setErrMsg('Please fill in family member name, private address, and emergency contact.');
      return;
    }
    setBusy(true);
    setErrMsg(null);
    try {
      await saveFamilyProfile(userProfile.uid, {
        memberName: famName,
        relationship: famRel,
        area: famArea,
        privateAddress: famAddr,
        emergencyContactName: famEmgName,
        emergencyContactPhone: famEmgPhone,
      });
      setFamName('');
      setFamAddr('');
      setFamEmgName('');
      setFamEmgPhone('');
      setStatusMsg('Family profile saved privately.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not save family profile.');
    } finally {
      setBusy(false);
    }
  };

  const subTabs: { id: typeof section; label: string }[] = [
    { id: 'profile', label: 'Profile' },
    { id: 'verification', label: 'Verification' },
    { id: 'earnings', label: 'Earnings' },
    { id: 'privacy', label: 'Family & Privacy' },
    { id: 'safety', label: 'Safety & Support' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl overflow-x-auto">
        {subTabs.map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() => {
              setStatusMsg(null);
              setErrMsg(null);
              onSelectSection(st.id);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              section === st.id
                ? 'bg-white text-[#0B5D4B] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {st.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          {statusMsg}
        </div>
      )}
      {errMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
          {errMsg}
        </div>
      )}

      {section === 'profile' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Account Profile</h2>
              <span className="text-xs font-medium text-[#0B5D4B] capitalize">
                {userProfile.verificationLevel.replace('_', ' ')}
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Full Name</span>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Primary Lahore Area</span>
                <select
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white"
                >
                  {LAHORE_AREAS.map((a) => (
                    <option key={a.id} value={a.name}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">About / Helper Bio</span>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </label>

            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Account Focus</span>
                <select
                  value={accountMode}
                  onChange={(e) => setAccountMode(e.target.value as UserProfile['accountMode'])}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white"
                >
                  <option value="both">Both Requester & Helper</option>
                  <option value="requester">Mostly Requester</option>
                  <option value="helper">Mostly Helper</option>
                  <option value="overseas">Overseas Family Supporter</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  Helper Working Radius (km)
                </span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={workingRadiusKm}
                  onChange={(e) => setWorkingRadiusKm(Number(e.target.value) || 8)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm tabular-nums"
                />
              </label>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={helperAvailable}
                onChange={(e) => setHelperAvailable(e.target.checked)}
                className="accent-[#0B5D4B]"
              />
              Show me as available to receive nearby Lahore task alerts
            </label>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveProfile()}
              className="px-5 py-2.5 rounded-xl bg-[#0B5D4B] text-white text-sm font-semibold hover:bg-[#094A3B]"
            >
              Save Profile Changes
            </button>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Trust & Activity Summary</h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-3 rounded-xl bg-[#F8FAF9]">
                  <div className="text-xs text-slate-500">Tasks Involved</div>
                  <div className="text-lg font-bold text-slate-900 tabular-nums">
                    {myTasks.length}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8FAF9]">
                  <div className="text-xs text-slate-500">Rating</div>
                  <div className="text-lg font-bold text-slate-900 tabular-nums">
                    ★ {(userProfile.ratingAvg ?? 5).toFixed(1)}
                  </div>
                </div>
              </div>
              <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-100">
                <div>Email: {privateInfo?.email} (Verified via Google)</div>
                <div>
                  Mobile: {privateInfo?.phoneVerified ? `${privateInfo.phone} (Verified)` : 'Not verified'}
                </div>
                <div>
                  CNIC: {privateInfo?.cnicStatus === 'verified' ? 'Verified' : privateInfo?.cnicStatus || 'None'}
                </div>
                <div>
                  University: {userProfile.universityName || 'Not linked'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {section === 'verification' && (
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Phone OTP */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">1. Mobile OTP</h3>
              {privateInfo?.phoneVerified && (
                <CheckCircle2 className="w-5 h-5 text-[#0B5D4B]" />
              )}
            </div>
            <p className="text-xs text-slate-600">
              Sandbox OTP verification (real SMS delivery requires an external Pakistani SMS gateway).
            </p>
            <input
              type="text"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="+92 300 1234567"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-mono-tabular"
            />
            {!otpRequested ? (
              <button
                type="button"
                onClick={() => setOtpRequested(true)}
                className="w-full py-2.5 rounded-xl border border-slate-200 text-xs font-semibold hover:bg-slate-50"
              >
                Request Sandbox OTP (Use 123456)
              </button>
            ) : (
              <div className="space-y-2">
                <input
                  type="text"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="Enter 123456"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono-tabular"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleVerifySandboxOtp()}
                  className="w-full py-2.5 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold"
                >
                  Verify OTP
                </button>
              </div>
            )}
          </div>

          {/* CNIC Verification */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">2. CNIC Verification</h3>
              <ShieldCheck className="w-5 h-5 text-[#0B5D4B]" />
            </div>
            <p className="text-xs text-slate-600">
              Required for Overseas Family Assistance helpers. Full CNIC numbers are never stored or shown publicly.
            </p>
            <div className="text-xs font-medium text-slate-700">
              Current Status: <span className="capitalize">{privateInfo?.cnicStatus || 'none'}</span>
              {privateInfo?.cnicMasked ? ` (${privateInfo.cnicMasked})` : ''}
            </div>
            <input
              type="text"
              value={cnicInput}
              onChange={(e) => setCnicInput(e.target.value)}
              placeholder="35202-1234567-1"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-mono-tabular"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSubmitCnic()}
              className="w-full py-2.5 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold hover:bg-[#094A3B]"
            >
              Submit Masked CNIC for Admin Review
            </button>
          </div>

          {/* University Student Verification */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">3. University ID</h3>
              <GraduationCap className="w-5 h-5 text-[#0F4C81]" />
            </div>
            <p className="text-xs text-slate-600">
              Unlock your university&apos;s private campus feed in Lahore.
            </p>
            <select
              value={selectedUniId}
              onChange={(e) => {
                setSelectedUniId(e.target.value);
                const next = uniList.find((u) => u.id === e.target.value);
                if (next?.departments?.[0]) setDepartment(next.departments[0]);
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              {uniList.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.shortName} — {u.campusArea}
                </option>
              ))}
            </select>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              {(selectedUni.departments || ['General Studies']).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <input
              type="email"
              value={uniEmail}
              onChange={(e) => setUniEmail(e.target.value)}
              placeholder={`student@${selectedUni.domain}`}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              placeholder="Roll / Student ID (e.g. BSCS-2023-104)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleVerifyStudent()}
              className="w-full py-2.5 rounded-xl bg-[#0F4C81] text-white text-xs font-semibold hover:bg-[#0D3F6B]"
            >
              Verify Campus Access
            </button>
          </div>
        </div>
      )}

      {section === 'earnings' && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="text-xs text-slate-500">Sandbox Released Earnings</div>
              <div className="text-2xl font-bold text-[#0B5D4B] font-mono-tabular mt-1">
                {formatPkr(totalEarnedPkr)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="text-xs text-slate-500">Authorized (Pending Completion)</div>
              <div className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
                {formatPkr(pendingPayoutPkr)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="text-xs text-slate-500">Saved Payout Method</div>
              <div className="text-sm font-semibold text-slate-900 mt-1 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#0B5D4B]" />
                {privateInfo?.savedPaymentMethod || 'jazzcash'} (Sandbox)
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900">
                Transaction History (Sandbox Ledger)
              </h3>
              <select
                value={privateInfo?.savedPaymentMethod || 'jazzcash'}
                onChange={(e) =>
                  void updateUserPrivateInfo(userProfile.uid, {
                    savedPaymentMethod: e.target.value as PaymentGatewayId,
                  })
                }
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-white"
              >
                {PAYMENT_GATEWAYS.map((g) => (
                  <option key={g.id} value={g.id}>
                    Default: {g.label}
                  </option>
                ))}
              </select>
            </div>

            {transactions.length === 0 ? (
              <p className="text-sm text-slate-500">
                No transactions yet. Completed task settlements appear here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {transactions.map((tx) => (
                  <div key={tx.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div>
                      <div className="font-medium text-slate-900">{tx.taskTitle}</div>
                      <div className="text-xs text-slate-500">
                        {tx.referenceCode} · {tx.gateway} · {tx.status.replace('_', ' ')}
                      </div>
                    </div>
                    <div className="text-right font-mono-tabular">
                      <div className="font-semibold text-slate-900">
                        {tx.payeeUid === userProfile.uid ? '+' : '-'}
                        {formatPkr(
                          tx.payeeUid === userProfile.uid ? tx.netPayoutPkr : tx.grossAmountPkr
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        Fee {formatPkr(tx.platformFeePkr)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'privacy' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Globe2 className="w-5 h-5 text-amber-700" />
              <h3 className="text-base font-bold text-slate-900">
                Overseas Family Member Profiles (Private)
              </h3>
            </div>
            <p className="text-xs text-slate-600">
              Save parent or relative profiles in Lahore. Exact addresses and emergency phone numbers are stored privately and shared only when you select a helper.
            </p>

            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={famName}
                onChange={(e) => setFamName(e.target.value)}
                placeholder="Family member name"
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={famRel}
                onChange={(e) => setFamRel(e.target.value)}
                placeholder="Relationship (e.g. Parents)"
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <select
                value={famArea}
                onChange={(e) => setFamArea(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {LAHORE_AREAS.map((a) => (
                  <option key={a.id} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={famAddr}
                onChange={(e) => setFamAddr(e.target.value)}
                placeholder="Private street address in Lahore"
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={famEmgName}
                onChange={(e) => setFamEmgName(e.target.value)}
                placeholder="Emergency contact name"
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={famEmgPhone}
                onChange={(e) => setFamEmgPhone(e.target.value)}
                placeholder="Emergency contact phone"
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAddFamily()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0B5D4B] text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Save Family Profile
            </button>

            <div className="space-y-2.5 pt-3 border-t border-slate-100">
              {familyProfiles.map((fp) => (
                <div
                  key={fp.id}
                  className="p-3.5 rounded-xl bg-[#F8FAF9] border border-slate-200 flex items-start justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {fp.memberName} · {fp.relationship}
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      {fp.area} — {fp.privateAddress}
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      Emergency: {fp.emergencyContactName} ({fp.emergencyContactPhone})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteFamilyProfile(userProfile.uid, fp.id)}
                    aria-label="Delete family profile"
                    className="text-slate-400 hover:text-red-600 p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#0B5D4B]" />
              <h3 className="text-base font-semibold text-slate-900">Privacy & Security Controls</h3>
            </div>
            <ul className="text-xs text-slate-600 space-y-2.5 leading-relaxed">
              <li>• Public task feeds display Lahore areas only (e.g. Model Town, Gulberg) — never street addresses.</li>
              <li>• CNIC digits are masked locally and stored in owner/admin-restricted private documents.</li>
              <li>• University feeds enforce campus verification before posting or reading private details.</li>
              <li>• Task chat stays scoped to each task so phone numbers remain protected.</li>
            </ul>
          </div>
        </div>
      )}

      {section === 'safety' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 max-w-2xl">
          <h3 className="text-base font-bold text-slate-900">Safety & Support Center</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Report unsafe behavior, escalate an Overseas family visit concern, or open a task dispute. For immediate medical emergencies in Lahore, contact local emergency services (Rescue 1122).
          </p>
          <input
            type="text"
            value={supportReason}
            onChange={(e) => setSupportReason(e.target.value)}
            placeholder="Subject or issue summary"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
          />
          <textarea
            rows={3}
            value={supportDetails}
            onChange={(e) => setSupportDetails(e.target.value)}
            placeholder="Share details, task title, or helper/requester name..."
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
          />
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (!supportReason.trim() || !supportDetails.trim()) {
                setErrMsg('Please enter a subject and details.');
                return;
              }
              setBusy(true);
              try {
                await submitSafetyReport({
                  reporterUid: userProfile.uid,
                  category: 'safety',
                  reason: supportReason,
                  details: supportDetails,
                });
                setSupportReason('');
                setSupportDetails('');
                setStatusMsg('Support ticket submitted to Madadgaaar Trust & Safety.');
              } finally {
                setBusy(false);
              }
            }}
            className="px-5 py-2.5 rounded-xl bg-[#0B5D4B] text-white text-sm font-semibold"
          >
            Submit Support Request
          </button>
        </div>
      )}

      {section === 'settings' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 max-w-xl">
          <h3 className="text-base font-bold text-slate-900">Application Settings</h3>
          <div className="flex items-center justify-between py-3 border-b border-slate-100">
            <div>
              <div className="text-sm font-medium text-slate-900">Display Language</div>
              <div className="text-xs text-slate-500">Switch between English and Urdu (اردو)</div>
            </div>
            <button
              type="button"
              onClick={onToggleLanguage}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold hover:bg-slate-50"
            >
              {language === 'en' ? 'Switch to اردو' : 'Switch to English'}
            </button>
          </div>
          <div className="flex items-center justify-between pt-2">
            <div>
              <div className="text-sm font-medium text-slate-900">Session</div>
              <div className="text-xs text-slate-500">Signed in as {privateInfo?.email}</div>
            </div>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="px-4 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50"
            >
              Sign Out
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
