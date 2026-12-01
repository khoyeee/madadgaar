import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, ExternalLink, Globe2, GraduationCap, MapPin, ShieldCheck } from 'lucide-react';
import { HERO_COMMUNITY_IMAGE } from '../constants/lahoreData';
import { Language } from '../types';

interface SplashAndOnboardingProps {
  mode: 'splash' | 'onboarding' | 'auth';
  language: Language;
  onToggleLanguage: () => void;
  onContinueToOnboarding: () => void;
  onContinueToAuth: () => void;
  onGoogleSignIn: () => Promise<void>;
  onEnterPreview: () => void;
  authLoading: boolean;
  authError: string | null;
}

const ONBOARDING_STEPS = [
  {
    title: 'Post any everyday, campus, or family task',
    desc: 'Set pickup and dropoff areas in Lahore, attach instructions, and pick a fixed PKR price or open offers.',
    detail: 'Citywide · University · Overseas',
  },
  {
    title: 'Compare offers and negotiate transparently',
    desc: 'Nearby verified helpers send offers or counteroffers. Chat directly inside the task before locking in.',
    detail: 'One helper assigned per task',
  },
  {
    title: 'Track milestones with check-ins & OTPs',
    desc: 'For sensitive Overseas family visits, helpers verify arrival, check-in, and visit completion OTP.',
    detail: 'CNIC & Student ID verification tiers',
  },
  {
    title: 'Confirm completion and settle in PKR',
    desc: 'Review the completed task, settle via sandbox JazzCash, Easypaisa, Bank Transfer, or Card adapter, and rate each other.',
    detail: 'Mutual 5-star reviews',
  },
];

export const SplashAndOnboarding: React.FC<SplashAndOnboardingProps> = ({
  mode,
  language,
  onToggleLanguage,
  onContinueToOnboarding,
  onContinueToAuth,
  onGoogleSignIn,
  onEnterPreview,
  authLoading,
  authError,
}) => {
  const [stepIdx, setStepIdx] = useState(0);

  if (mode === 'splash') {
    return (
      <div className="min-h-screen bg-[#0B5D4B] text-white flex flex-col justify-between p-6 sm:p-10">
        <div className="max-w-5xl w-full mx-auto flex items-center justify-between">
          <span className="font-display text-xl font-bold tracking-tight">Madadgaaar</span>
          <button
            type="button"
            onClick={onToggleLanguage}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium transition-colors"
          >
            {language === 'en' ? 'اردو' : 'English'}
          </button>
        </div>

        <div className="max-w-5xl w-full mx-auto grid lg:grid-cols-12 gap-10 items-center py-10">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-sm text-emerald-200 font-medium">
              Lahore Community Task Marketplace
            </p>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-balance leading-tight">
              {language === 'en'
                ? 'Someone Needs Help. Someone Can Help.'
                : 'کسی کو مدد چاہیے۔ کوئی مدد کر سکتا ہے۔'}
            </h1>
            <p className="text-base text-emerald-100/90 max-w-xl leading-relaxed">
              Connect with verified neighbors in Lahore, fellow university students on campus, and trusted helpers supporting overseas families.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void onGoogleSignIn()}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-amber-400 text-slate-950 font-semibold text-sm hover:bg-amber-300 disabled:opacity-60 transition-colors"
              >
                {authLoading ? 'Signing in...' : 'Continue with Google'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onContinueToOnboarding}
                className="px-5 py-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-medium transition-colors"
              >
                How It Works
              </button>
              <button
                type="button"
                onClick={onEnterPreview}
                className="px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-medium transition-colors"
              >
                Explore Marketplace
              </button>
            </div>
            {authError && (
              <div className="p-3 rounded-xl bg-red-950/60 border border-red-300/30 text-xs text-red-100 space-y-2">
                <p>{authError}</p>
                {typeof window !== 'undefined' && window.self !== window.top && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-amber-300 underline"
                  >
                    Open App in New Tab to Sign In
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-3xl overflow-hidden border border-white/15 bg-emerald-950/40 aspect-[16/10]">
              <img
                src={HERO_COMMUNITY_IMAGE}
                alt="Madadgaaar helper delivering groceries in Lahore"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        <div className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-emerald-200/80 border-t border-white/15 pt-6">
          <span>Citywide Lahore · University Campuses · Overseas Family Care</span>
          <span>PKR Transparent Bidding</span>
        </div>
      </div>
    );
  }

  if (mode === 'onboarding') {
    const step = ONBOARDING_STEPS[stepIdx];
    return (
      <div className="min-h-screen bg-[#F8FAF9] flex flex-col justify-between p-6 sm:p-10">
        <div className="max-w-4xl w-full mx-auto flex items-center justify-between">
          <span className="font-display text-lg font-bold text-[#0B5D4B]">Madadgaaar</span>
          <button
            type="button"
            onClick={onContinueToAuth}
            className="text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            Skip to Sign In
          </button>
        </div>

        <div className="max-w-4xl w-full mx-auto bg-white border border-slate-200 rounded-3xl p-6 sm:p-10 my-8 grid md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-7 space-y-5">
            <p className="text-xs font-medium text-[#0B5D4B]">
              Step 0{stepIdx + 1} of 04 · {step.detail}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
              {step.title}
            </h2>
            <p className="text-slate-600 leading-relaxed">{step.desc}</p>

            <div className="flex items-center gap-2 pt-2">
              {ONBOARDING_STEPS.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Onboarding step ${idx + 1}`}
                  onClick={() => setStepIdx(idx)}
                  className={`h-2 rounded-full transition-all ${
                    idx === stepIdx ? 'w-8 bg-[#0B5D4B]' : 'w-2 bg-slate-200'
                  }`}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-4">
              {stepIdx < ONBOARDING_STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => i + 1)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0B5D4B] text-white text-sm font-medium hover:bg-[#094A3B] transition-colors"
                >
                  Next Step
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onContinueToAuth}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#0B5D4B] text-white text-sm font-medium hover:bg-[#094A3B] transition-colors"
                >
                  Continue to Account
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onEnterPreview}
                className="px-4 py-3 rounded-xl border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors"
              >
                Browse Demo First
              </button>
            </div>
          </div>

          <div className="md:col-span-5 space-y-3">
            <div className="p-4 rounded-2xl bg-[#F8FAF9] border border-slate-200 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <MapPin className="w-4 h-4 text-[#0B5D4B]" />
                Citywide Lahore
              </div>
              <p className="text-xs text-slate-600">
                Groceries, pharmacy pickups, documents, and local errands across Walton, Gulberg, Wapda Town, DHA, and more.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#F8FAF9] border border-slate-200 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <GraduationCap className="w-4 h-4 text-[#0F4C81]" />
                University Campuses
              </div>
              <p className="text-xs text-slate-600">
                Verified student feeds for PU, LUMS, UET, FAST, COMSATS, UMT, Kinnaird, and BNU.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#F8FAF9] border border-slate-200 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Globe2 className="w-4 h-4 text-amber-700" />
                Overseas Family Care
              </div>
              <p className="text-xs text-slate-600">
                Visit check-ins, OTP completion, private family profiles, and non-medical accompaniment.
              </p>
            </div>
          </div>
        </div>

        <div className="max-w-4xl w-full mx-auto text-center text-xs text-slate-500">
          Madadgaaar · Community-Powered Assistance for Lahore
        </div>
      </div>
    );
  }

  // mode === 'auth'
  return (
    <div className="min-h-screen bg-[#F8FAF9] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-7 space-y-6">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-display text-xl font-bold text-[#0B5D4B]">Madadgaaar</span>
            <button
              type="button"
              onClick={onToggleLanguage}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              {language === 'en' ? 'اردو' : 'English'}
            </button>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Sign in to Madadgaaar</h1>
          <p className="text-sm text-slate-600">
            One flexible account lets you post tasks as a Requester and earn in PKR as a Helper.
          </p>
        </div>

        <div className="space-y-3 text-xs text-slate-600 bg-[#F8FAF9] border border-slate-200 rounded-2xl p-4">
          <div className="flex items-center gap-2 text-slate-800 font-medium">
            <ShieldCheck className="w-4 h-4 text-[#0B5D4B]" />
            <span>Verified Community Safeguards</span>
          </div>
          <p className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#0B5D4B] shrink-0" />
            CNIC & Student ID verification tiers protect sensitive tasks
          </p>
          <p className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#0B5D4B] shrink-0" />
            Private home addresses stay hidden until a helper is selected
          </p>
        </div>

        {authError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 space-y-2">
            <p>{authError}</p>
            {typeof window !== 'undefined' && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-[#0B5D4B] underline"
              >
                Open Madadgaaar in New Tab & Try Again
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={authLoading}
            onClick={() => void onGoogleSignIn()}
            className="w-full py-3.5 px-4 rounded-xl bg-[#0B5D4B] text-white font-semibold text-sm hover:bg-[#094A3B] disabled:opacity-60 transition-colors"
          >
            {authLoading ? 'Signing in...' : 'Continue with Google'}
          </button>
          {typeof window !== 'undefined' && window.self !== window.top && !authError && (
            <a
              href={window.location.href}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 font-medium text-xs hover:bg-slate-50 transition-colors inline-flex items-center justify-center gap-1.5"
            >
              Popup blocked? Open in New Browser Tab
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={onEnterPreview}
            className="w-full py-3 px-4 rounded-xl border border-slate-200 text-slate-700 font-medium text-sm hover:bg-slate-50 transition-colors"
          >
            Browse Public Marketplace Preview
          </button>
        </div>
      </div>
    </div>
  );
};
