import React, { useEffect, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import {
  CANONICAL_UNIVERSITIES,
  LAHORE_AREAS,
  SUBCATEGORIES_BY_CATEGORY,
  calculateHaversineKm,
} from '../constants/lahoreData';
import { createTaskWithPrivateDetails, todayLocalYmd } from '../services/firestoreService';
import { BLUEPRINT_LIMITS, FamilyProfile, TaskCategory, University, UserProfile } from '../types';

interface CreateTaskModalProps {
  isOpen: boolean;
  initialCategory?: TaskCategory;
  userProfile: UserProfile | null;
  universities: University[];
  familyProfiles: FamilyProfile[];
  onClose: () => void;
  onRequireSignIn: () => void;
  onRequireUniversityVerification: () => void;
  onCreated: (taskId: string) => void;
}

export const CreateTaskModal: React.FC<CreateTaskModalProps> = ({
  isOpen,
  initialCategory = 'citywide',
  userProfile,
  universities,
  familyProfiles,
  onClose,
  onRequireSignIn,
  onRequireUniversityVerification,
  onCreated,
}) => {
  const [category, setCategory] = useState<TaskCategory>(initialCategory);
  const [subCategory, setSubCategory] = useState(SUBCATEGORIES_BY_CATEGORY[initialCategory][0]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [pricingMode, setPricingMode] = useState<'fixed' | 'open_to_offers'>('fixed');
  const [proposedAmountPkr, setProposedAmountPkr] = useState(500);
  const [urgency, setUrgency] = useState<'flexible' | 'today' | 'urgent'>('today');
  const [scheduledDate, setScheduledDate] = useState(() => todayLocalYmd());
  const [scheduledTime, setScheduledTime] = useState('17:00');
  const [estimatedDurationMin, setEstimatedDurationMin] = useState(45);
  const [pickupArea, setPickupArea] = useState(LAHORE_AREAS[3].name); // Walton Road
  const [dropoffArea, setDropoffArea] = useState(LAHORE_AREAS[4].name); // Wapda Town
  const [exactPickupAddress, setExactPickupAddress] = useState('');
  const [exactDropoffAddress, setExactDropoffAddress] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');

  // University fields
  const uniList = universities.length ? universities : (CANONICAL_UNIVERSITIES as University[]);
  const matchedUni =
    uniList.find((u) => u.id === userProfile?.universityId) || uniList[0];
  const [campusGate, setCampusGate] = useState(matchedUni?.gates?.[0] || 'Main Gate');
  const [department, setDepartment] = useState(matchedUni?.departments?.[0] || 'Main Library');

  // Overseas fields
  const [selectedFamilyId, setSelectedFamilyId] = useState('');
  const [familyMemberName, setFamilyMemberName] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [medicalDisclaimerAck, setMedicalDisclaimerAck] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setCategory(initialCategory);
    setSubCategory(SUBCATEGORIES_BY_CATEGORY[initialCategory][0]);
    setScheduledDate((prev) => (!prev || prev < todayLocalYmd() ? todayLocalYmd() : prev));
    if (initialCategory === 'university') {
      setProposedAmountPkr(150);
      setEstimatedDurationMin(20);
    } else if (initialCategory === 'overseas') {
      setProposedAmountPkr(2000);
      setEstimatedDurationMin(120);
    } else {
      setProposedAmountPkr(500);
      setEstimatedDurationMin(45);
    }
  }, [initialCategory, isOpen]);

  if (!isOpen) return null;

  const handleCategoryChange = (cat: TaskCategory) => {
    setCategory(cat);
    setSubCategory(SUBCATEGORIES_BY_CATEGORY[cat][0]);
    setErrorMsg(null);
    if (cat === 'university') {
      setProposedAmountPkr(150);
    } else if (cat === 'overseas') {
      setProposedAmountPkr(2000);
    } else {
      setProposedAmountPkr(500);
    }
  };

  const applyFamilyProfile = (profileId: string) => {
    setSelectedFamilyId(profileId);
    const found = familyProfiles.find((f) => f.id === profileId);
    if (found) {
      setFamilyMemberName(found.memberName);
      setPickupArea(found.area);
      setExactPickupAddress(found.privateAddress);
      setEmergencyContactName(found.emergencyContactName);
      setEmergencyContactPhone(found.emergencyContactPhone);
    }
  };

  const pickupCoords = LAHORE_AREAS.find((a) => a.name === pickupArea);
  const dropoffCoords = LAHORE_AREAS.find((a) => a.name === dropoffArea);
  const estKm =
    category === 'university'
      ? 0.4
      : calculateHaversineKm(
          pickupCoords?.lat,
          pickupCoords?.lng,
          dropoffCoords?.lat,
          dropoffCoords?.lng
        );

  const handleSubmit = async (asDraft: boolean) => {
    setErrorMsg(null);
    if (!userProfile) {
      onRequireSignIn();
      return;
    }

    if (
      category === 'university' &&
      userProfile.role !== 'admin' &&
      (!userProfile.universityId ||
        (userProfile.verificationLevel !== 'student_verified' &&
          userProfile.verificationLevel !== 'cnic_verified'))
    ) {
      onRequireUniversityVerification();
      return;
    }

    if (title.trim().length < BLUEPRINT_LIMITS.TITLE_MIN) {
      setErrorMsg('Please enter a descriptive task title (at least 4 characters).');
      return;
    }
    if (description.trim().length < BLUEPRINT_LIMITS.DESCRIPTION_MIN) {
      setErrorMsg('Please describe what needs to be done (at least 8 characters).');
      return;
    }
    if (category === 'overseas') {
      if (!emergencyContactName.trim() || !emergencyContactPhone.trim()) {
        setErrorMsg('Emergency contact name and phone are required for Overseas Family tasks.');
        return;
      }
      if (!medicalDisclaimerAck) {
        setErrorMsg(
          'Please confirm that this task requests accompaniment/errands only and not clinical medical treatment.'
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const taskId = await createTaskWithPrivateDetails({
        requesterUid: userProfile.uid,
        requesterName: userProfile.displayName,
        requesterVerified: userProfile.verificationLevel !== 'unverified',
        category,
        subCategory,
        title,
        description,
        pricingMode,
        proposedAmountPkr,
        urgency,
        scheduledDate,
        scheduledTime,
        estimatedDurationMin,
        pickupArea: category === 'university' ? campusGate : pickupArea,
        pickupLat: category === 'university' ? matchedUni.lat : pickupCoords?.lat,
        pickupLng: category === 'university' ? matchedUni.lng : pickupCoords?.lng,
        dropoffArea: category === 'university' ? department : dropoffArea,
        dropoffLat: category === 'university' ? matchedUni.lat + 0.002 : dropoffCoords?.lat,
        dropoffLng: category === 'university' ? matchedUni.lng + 0.002 : dropoffCoords?.lng,
        universityId: category === 'university' ? matchedUni.id : undefined,
        universityName: category === 'university' ? matchedUni.shortName : undefined,
        department: category === 'university' ? department : undefined,
        campusGate: category === 'university' ? campusGate : undefined,
        specialInstructions,
        medicalDisclaimerAck: category === 'overseas' ? medicalDisclaimerAck : undefined,
        exactPickupAddress,
        exactDropoffAddress,
        familyMemberName: category === 'overseas' ? familyMemberName : undefined,
        emergencyContactName: category === 'overseas' ? emergencyContactName : undefined,
        emergencyContactPhone: category === 'overseas' ? emergencyContactPhone : undefined,
        publishAsDraft: asDraft,
      });
      setTitle('');
      setDescription('');
      setSpecialInstructions('');
      onCreated(taskId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Post a Task</h2>
            <p className="text-xs text-slate-500">
              Private addresses are shared only after you select a helper
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {/* Category Segmented Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
            {(['citywide', 'university', 'overseas'] as TaskCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryChange(cat)}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  category === cat
                    ? 'bg-white text-[#0B5D4B] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'citywide'
                  ? 'Citywide Lahore'
                  : cat === 'university'
                  ? 'University'
                  : 'Overseas Family'}
              </button>
            ))}
          </div>

          {category === 'university' &&
            userProfile &&
            userProfile.role !== 'admin' &&
            userProfile.verificationLevel !== 'student_verified' &&
            userProfile.verificationLevel !== 'cnic_verified' && (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-amber-900">
                  University campus tasks require verifying your student email or university ID first.
                </p>
                <button
                  type="button"
                  onClick={onRequireUniversityVerification}
                  className="px-3 py-1.5 rounded-lg bg-amber-900 text-white text-xs font-medium"
                >
                  Verify Campus ID
                </button>
              </div>
            )}

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Task Type</span>
              <select
                value={subCategory}
                onChange={(e) => setSubCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:border-[#0B5D4B]"
              >
                {SUBCATEGORIES_BY_CATEGORY[category].map((sc) => (
                  <option key={sc} value={sc}>
                    {sc}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Urgency</span>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as 'flexible' | 'today' | 'urgent')}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:border-[#0B5D4B]"
              >
                <option value="urgent">Urgent (ASAP)</option>
                <option value="today">Today</option>
                <option value="flexible">Flexible Schedule</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700">Task Title</span>
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                category === 'university'
                  ? 'e.g. Collect parcel from Gate 2 and deliver to Islamic Studies'
                  : category === 'overseas'
                  ? 'e.g. Accompany parents to doctor appointment in Model Town'
                  : 'e.g. Pick up groceries from Walton and deliver to Wapda Town'
              }
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0B5D4B]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700">Detailed Requirements</span>
            <textarea
              rows={3}
              maxLength={BLUEPRINT_LIMITS.DESCRIPTION_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="List items, instructions, or appointment details clearly..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0B5D4B]"
            />
          </label>

          {/* Overseas Saved Family Profile */}
          {category === 'overseas' && (
            <div className="p-4 rounded-2xl bg-[#F8FAF9] border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Family Member & Emergency Details (Private)
                </span>
                {familyProfiles.length > 0 && (
                  <select
                    value={selectedFamilyId}
                    onChange={(e) => applyFamilyProfile(e.target.value)}
                    className="text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white"
                  >
                    <option value="">Load saved family profile...</option>
                    {familyProfiles.map((fp) => (
                      <option key={fp.id} value={fp.id}>
                        {fp.memberName} ({fp.relationship})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={familyMemberName}
                  onChange={(e) => setFamilyMemberName(e.target.value)}
                  placeholder="Parent / family name"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                />
                <input
                  type="text"
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  placeholder="Emergency contact name*"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                />
                <input
                  type="text"
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  placeholder="Emergency phone*"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                />
              </div>
            </div>
          )}

          {/* Location Fields */}
          {category === 'university' ? (
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">
                  Pickup Gate ({matchedUni?.shortName})
                </span>
                <select
                  value={campusGate}
                  onChange={(e) => setCampusGate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white"
                >
                  {(matchedUni?.gates || ['Main Gate']).map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Destination Department</span>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white"
                >
                  {(matchedUni?.departments || ['Main Library']).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">
                    Pickup Area (Public)
                  </span>
                  <select
                    value={pickupArea}
                    onChange={(e) => setPickupArea(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white"
                  >
                    {LAHORE_AREAS.map((a) => (
                      <option key={a.id} value={a.name}>
                        {a.name} ({a.zone})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">
                    Delivery / Destination Area (Public)
                  </span>
                  <select
                    value={dropoffArea}
                    onChange={(e) => setDropoffArea(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white"
                  >
                    {LAHORE_AREAS.map((a) => (
                      <option key={a.id} value={a.name}>
                        {a.name} ({a.zone})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.PRIVATE_ADDRESS_MAX}
                  value={exactPickupAddress}
                  onChange={(e) => setExactPickupAddress(e.target.value)}
                  placeholder="Exact pickup street/house (private until assigned)"
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.PRIVATE_ADDRESS_MAX}
                  value={exactDropoffAddress}
                  onChange={(e) => setExactDropoffAddress(e.target.value)}
                  placeholder="Exact destination address (private until assigned)"
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
              <p className="text-xs text-slate-500 tabular-nums">
                Estimated route distance: {estKm} km
              </p>
            </div>
          )}

          {/* Schedule & Pricing */}
          <div className="grid sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Date</span>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Time</span>
              <input
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Est. Duration (min)</span>
              <input
                type="number"
                min={5}
                max={1440}
                value={estimatedDurationMin}
                onChange={(e) => setEstimatedDurationMin(Number(e.target.value) || 30)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm tabular-nums"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Payment Mode</span>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setPricingMode('fixed')}
                  className={`py-2 px-3 rounded-lg text-xs font-medium ${
                    pricingMode === 'fixed' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Fixed Price
                </button>
                <button
                  type="button"
                  onClick={() => setPricingMode('open_to_offers')}
                  className={`py-2 px-3 rounded-lg text-xs font-medium ${
                    pricingMode === 'open_to_offers'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Open to Offers
                </button>
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Proposed Payment (PKR)</span>
              <input
                type="number"
                min={50}
                max={500000}
                value={proposedAmountPkr}
                onChange={(e) => setProposedAmountPkr(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono-tabular"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700">Special Instructions</span>
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.INSTRUCTIONS_MAX}
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              placeholder="Gate instructions, receipt requests, or accessibility notes..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </label>

          {category === 'overseas' && (
            <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 cursor-pointer">
              <input
                type="checkbox"
                checked={medicalDisclaimerAck}
                onChange={(e) => setMedicalDisclaimerAck(e.target.checked)}
                className="mt-0.5 accent-[#0B5D4B]"
              />
              <span>
                I understand Madadgaaar helpers provide accompaniment, errands, and companionship only — not doctors, nurses, or medical treatment.
              </span>
            </label>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmit(true)}
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
          >
            Save as Draft
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit(false)}
              className="px-5 py-2.5 rounded-xl bg-[#0B5D4B] text-white text-sm font-semibold hover:bg-[#094A3B] disabled:opacity-50"
            >
              {submitting ? 'Publishing...' : 'Publish Task'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
