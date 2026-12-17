import React, { useState } from 'react';
import {
  Zap,
  ShieldAlert,
  FilePlus2,
  SearchCheck,
  Clock,
  ArrowRight,
  PhoneCall,
  X,
  Building2,
} from 'lucide-react';

interface LandingGatewayProps {
  onNavigate: (
    view: 'consumer-auth' | 'provider-auth' | 'consumer-portal' | 'provider-portal',
    intent?: 'register' | 'track'
  ) => void;
  hasConsumerSession: boolean;
  hasProviderSession: boolean;
}

export const LandingGateway: React.FC<LandingGatewayProps> = ({
  onNavigate,
  hasConsumerSession,
  hasProviderSession,
}) => {
  const [infoModal, setInfoModal] = useState<'about' | 'help' | null>(null);

  const handleRegisterClick = () => {
    onNavigate(hasConsumerSession ? 'consumer-portal' : 'consumer-auth', 'register');
  };

  const handleTrackClick = () => {
    onNavigate(hasConsumerSession ? 'consumer-portal' : 'consumer-auth', 'track');
  };

  return (
    <div className="min-h-screen bg-[#F8F5ED] text-[#242824] flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-[#F8F5ED]/95 backdrop-blur-sm border-b border-[#EFE9DC]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#174C3C] text-[#D6AD60] flex items-center justify-center shadow-sm">
              <Zap className="w-5 h-5" />
            </div>
            <div className="leading-tight">
              <span className="font-serif-editorial font-bold text-lg text-[#174C3C] tracking-tight block">
                Vidyut Seva
              </span>
              <span className="text-[10px] uppercase tracking-[0.14em] text-[#242824]/60 font-semibold">
                Electricity Consumer Care
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#242824]/80">
            <a href="#top" className="text-[#174C3C] font-semibold">
              Home
            </a>
            <button
              type="button"
              onClick={() => setInfoModal('about')}
              className="hover:text-[#174C3C] transition cursor-pointer"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('help')}
              className="hover:text-[#174C3C] transition cursor-pointer"
            >
              Help / Contact
            </button>
            <button
              type="button"
              onClick={() =>
                onNavigate(hasProviderSession ? 'provider-portal' : 'provider-auth')
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-[#EFE9DC] text-[#242824] hover:bg-[#DCE8DA] hover:text-[#174C3C] transition cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Department Login</span>
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                onNavigate(hasConsumerSession ? 'consumer-portal' : 'consumer-auth')
              }
              className="px-4 py-2 rounded-xl bg-[#174C3C] hover:bg-[#10382C] text-[#F8F5ED] text-sm font-semibold shadow-sm transition cursor-pointer"
            >
              {hasConsumerSession ? 'My Dashboard' : 'Login / Register'}
            </button>
          </div>
        </div>
      </header>

      {/* Minimal, Welcoming Consumer Hero */}
      <main id="top" className="flex-1 flex flex-col justify-center">
        <section className="max-w-6xl w-full mx-auto px-5 sm:px-8 pt-12 pb-10 sm:pt-16 sm:pb-14">
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6 animate-fade-up">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#DCE8DA] text-[#174C3C] text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-[#239B75]" />
                <span>24×7 Public Electricity Grievance Redressal</span>
              </div>

              <h1 className="heading-editorial text-4xl sm:text-5xl lg:text-6xl text-[#174C3C] leading-[1.08]">
                Your Voice.{' '}
                <span className="text-[#C96F50]">Our Responsibility.</span>
              </h1>

              <p className="text-base sm:text-lg text-[#242824]/75 max-w-xl leading-relaxed">
                Report electricity-related problems easily. Track your complaints and stay informed until your issue is resolved.
              </p>

              {/* Strictly Two Prominent Primary Actions */}
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={handleRegisterClick}
                  className="px-7 py-4 rounded-xl bg-[#174C3C] hover:bg-[#10382C] text-[#F8F5ED] font-semibold text-base inline-flex items-center gap-2.5 shadow-md hover:shadow-lg hover:-translate-y-0.5 transition cursor-pointer"
                >
                  <FilePlus2 className="w-5 h-5 text-[#D6AD60]" />
                  <span>Register a Complaint</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleTrackClick}
                  className="px-7 py-4 rounded-xl bg-[#EFE9DC] hover:bg-[#DCE8DA] text-[#174C3C] border border-[#174C3C]/20 font-semibold text-base inline-flex items-center gap-2.5 hover:-translate-y-0.5 transition cursor-pointer"
                >
                  <SearchCheck className="w-5 h-5 text-[#239B75]" />
                  <span>Track My Complaint</span>
                </button>
              </div>
            </div>

            {/* Subtle Abstract Electricity Energy-Line Illustration */}
            <div className="lg:col-span-5 flex justify-center animate-fade-up">
              <div className="relative w-full max-w-md aspect-[4/3] rounded-3xl bg-gradient-to-br from-[#174C3C] via-[#1C5B48] to-[#242824] p-7 shadow-xl overflow-hidden flex flex-col justify-between text-[#F8F5ED]">
                {/* Abstract Flowing Energy Lines */}
                <svg
                  viewBox="0 0 400 280"
                  className="absolute inset-0 w-full h-full opacity-50 pointer-events-none"
                  fill="none"
                >
                  <path
                    d="M-20 210 C 70 150, 140 235, 220 140 C 280 70, 340 130, 420 55"
                    stroke="#D6AD60"
                    strokeWidth="2.5"
                    className="animate-energy-line"
                  />
                  <path
                    d="M-20 240 C 90 190, 165 255, 255 170 C 310 115, 360 155, 420 95"
                    stroke="#239B75"
                    strokeWidth="2"
                    className="animate-energy-line"
                    style={{ animationDelay: '1.5s' }}
                  />
                  <circle cx="220" cy="140" r="6" fill="#D6AD60" opacity="0.9" />
                  <circle cx="220" cy="140" r="16" stroke="#D6AD60" strokeOpacity="0.35" strokeWidth="1.5" />
                  <circle cx="110" cy="185" r="4" fill="#DCE8DA" opacity="0.8" />
                  <circle cx="325" cy="108" r="5" fill="#C96F50" opacity="0.9" />
                </svg>

                <div className="relative z-10 flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-[0.16em] text-[#DCE8DA]/80 font-semibold">
                    Citizen Grid Care
                  </span>
                  <div className="w-10 h-10 rounded-full bg-[#D6AD60]/20 border border-[#D6AD60]/40 flex items-center justify-center animate-soft-float">
                    <Zap className="w-5 h-5 text-[#D6AD60]" />
                  </div>
                </div>

                <div className="relative z-10 space-y-2">
                  <p className="heading-editorial text-2xl text-[#F8F5ED] leading-snug">
                    “Reliable power begins with a{' '}
                    <span className="text-[#D6AD60]">heard citizen</span>.”
                  </p>
                  <p className="text-xs text-[#DCE8DA]/80">
                    Pin the exact problem location, receive instant ticket confirmation, and follow every step to restoration.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Three Compact Informational Cards */}
        <section className="max-w-6xl w-full mx-auto px-5 sm:px-8 pb-8">
          <div className="grid md:grid-cols-3 gap-5">
            <div className="bg-white/90 rounded-2xl border border-[#EFE9DC] p-6 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition">
              <div className="w-10 h-10 rounded-xl bg-[#DCE8DA] text-[#174C3C] flex items-center justify-center mb-4">
                <FilePlus2 className="w-5 h-5" />
              </div>
              <h2 className="font-serif-editorial font-bold italic text-lg text-[#174C3C] mb-1.5">
                Easy Complaint Registration
              </h2>
              <p className="text-sm text-[#242824]/75 leading-relaxed">
                Report power interruptions, voltage faults, or billing issues in three simple steps—even for a location away from home.
              </p>
            </div>

            <div className="bg-white/90 rounded-2xl border border-[#EFE9DC] p-6 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition">
              <div className="w-10 h-10 rounded-xl bg-[#EFE9DC] text-[#C96F50] flex items-center justify-center mb-4">
                <SearchCheck className="w-5 h-5" />
              </div>
              <h2 className="font-serif-editorial font-bold italic text-lg text-[#174C3C] mb-1.5">
                Transparent Complaint Tracking
              </h2>
              <p className="text-sm text-[#242824]/75 leading-relaxed">
                Follow your complaint from submission to field technician dispatch and final restoration with clear timeline updates.
              </p>
            </div>

            <div className="bg-white/90 rounded-2xl border border-[#EFE9DC] p-6 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition">
              <div className="w-10 h-10 rounded-xl bg-[#D6AD60]/20 text-[#174C3C] flex items-center justify-center mb-4">
                <Clock className="w-5 h-5" />
              </div>
              <h2 className="font-serif-editorial font-bold italic text-lg text-[#174C3C] mb-1.5">
                Faster Issue Resolution
              </h2>
              <p className="text-sm text-[#242824]/75 leading-relaxed">
                Complaints reach the responsible local office quickly with clear response-time accountability and priority hazard escalation.
              </p>
            </div>
          </div>

          {/* Compact Emergency Safety Notice */}
          <div className="mt-6 rounded-2xl bg-[#783D4B] text-[#F8F5ED] px-6 py-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
            <div className="flex items-start sm:items-center gap-3.5 max-w-3xl">
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5 text-[#D6AD60]" />
              </div>
              <div className="text-xs sm:text-sm leading-relaxed">
                <strong className="font-serif-editorial italic text-base text-[#D6AD60] mr-1.5">
                  Electrical Safety Emergency:
                </strong>
                If you see a fallen live wire, sparking transformer, exposed conductor, or shock hazard, keep a safe distance and report immediately via the emergency helpline <strong className="underline">1912</strong> or submit an urgent complaint for immediate dispatch.
              </div>
            </div>
            <button
              type="button"
              onClick={handleRegisterClick}
              className="px-4 py-2 rounded-xl bg-[#F8F5ED] text-[#783D4B] font-bold text-xs hover:bg-[#EFE9DC] transition shrink-0 cursor-pointer"
            >
              Report Hazard Now
            </button>
          </div>
        </section>
      </main>

      {/* Clean Compact Footer */}
      <footer className="border-t border-[#EFE9DC] bg-[#EFE9DC]/50 py-5 px-5 sm:px-8">
        <div className="max-w-6xl mx-auto flex flex-wrap justify-between items-center gap-3 text-xs text-[#242824]/70">
          <span>
            &copy; {new Date().getFullYear()} Vidyut Seva · Electricity Complaint Management System
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setInfoModal('help')}
              className="hover:text-[#174C3C] cursor-pointer"
            >
              24×7 Helpline: 1912
            </button>
            <button
              type="button"
              onClick={() =>
                onNavigate(hasProviderSession ? 'provider-portal' : 'provider-auth')
              }
              className="font-semibold text-[#174C3C] hover:underline cursor-pointer"
            >
              Authorized Electricity Department Portal →
            </button>
          </div>
        </div>
      </footer>

      {/* About / Help Compact Modal */}
      {infoModal && (
        <div className="fixed inset-0 z-50 bg-[#242824]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#F8F5ED] rounded-2xl border border-[#EFE9DC] shadow-xl max-w-lg w-full p-6 space-y-4 animate-fade-up">
            <div className="flex items-center justify-between">
              <h3 className="heading-editorial text-2xl text-[#174C3C]">
                {infoModal === 'about' ? 'About Vidyut Seva' : 'Help & Contact Support'}
              </h3>
              <button
                onClick={() => setInfoModal(null)}
                className="p-1.5 rounded-lg hover:bg-[#EFE9DC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {infoModal === 'about' ? (
              <p className="text-sm text-[#242824]/80 leading-relaxed">
                Vidyut Seva connects electricity consumers directly with local distribution offices, maintenance teams, and field technicians. Every complaint receives a unique tracking ID, clear regulatory response-time deadlines, and prioritized handling for electrical safety hazards.
              </p>
            ) : (
              <div className="space-y-3 text-sm text-[#242824]/80">
                <div className="p-3.5 rounded-xl bg-[#EFE9DC] flex items-center gap-3">
                  <PhoneCall className="w-5 h-5 text-[#174C3C]" />
                  <div>
                    <div className="font-bold text-[#174C3C]">24×7 Toll-Free Helpline: 1912</div>
                    <div className="text-xs">For fallen wires, fire, or immediate electrical emergencies.</div>
                  </div>
                </div>
                <p className="text-xs text-[#242824]/70">
                  Consumer Support Desk: support@vidyutseva.gov.in · Operating Hours: 24 hours, 7 days a week.
                </p>
              </div>
            )}
            <div className="flex justify-end">
              <button
                onClick={() => setInfoModal(null)}
                className="px-4 py-2 rounded-xl bg-[#174C3C] text-[#F8F5ED] text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
