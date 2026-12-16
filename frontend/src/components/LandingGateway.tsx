import React from 'react';
import {
  Zap,
  ShieldAlert,
  UserCheck,
  Building2,
  MapPin,
  Clock,
  BrainCircuit,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';

interface LandingGatewayProps {
  onNavigate: (view: 'consumer-auth' | 'provider-auth' | 'consumer-portal' | 'provider-portal') => void;
  hasConsumerSession: boolean;
  hasProviderSession: boolean;
}

export const LandingGateway: React.FC<LandingGatewayProps> = ({
  onNavigate,
  hasConsumerSession,
  hasProviderSession,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Utility Banner */}
      <div className="bg-slate-900 text-slate-200 text-xs py-2 px-6 flex flex-wrap justify-between items-center gap-2">
        <span className="font-medium tracking-wide">
          STATE ELECTRICITY DISTRIBUTION UTILITY · AI-ENABLED GRIEVANCE REDRESSAL &amp; SAFETY COMMAND
        </span>
        <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
          <ShieldAlert className="w-3.5 h-3.5" />
          24x7 Electrical Hazard Priority Escalation Active
        </span>
      </div>

      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-900 text-white flex items-center justify-center shadow-sm">
              <Zap className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 leading-tight">
                PowerGrid Care · ECMS
              </h1>
              <p className="text-xs text-slate-500">
                AI-Powered Electricity Complaint Management &amp; Resolution System
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => onNavigate(hasConsumerSession ? 'consumer-portal' : 'consumer-auth')}
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition cursor-pointer"
            >
              {hasConsumerSession ? 'Open Consumer Portal' : 'Consumer Login / Register'}
            </button>
            <button
              onClick={() => onNavigate(hasProviderSession ? 'provider-portal' : 'provider-auth')}
              className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-300 bg-slate-900 text-white hover:bg-slate-800 transition cursor-pointer"
            >
              {hasProviderSession ? 'Open Employee Dashboard' : 'Electricity Dept. Login'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Two-Portal Selection */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10">
        <div className="text-center max-w-3xl mx-auto mb-10">
          <span className="inline-block px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold uppercase tracking-wider mb-3">
            Dual-Portal Public Utility Platform
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Fast, Transparent &amp; Safety-First Electricity Grievance Resolution
          </h2>
          <p className="mt-3 text-slate-600 text-base">
            Select your dedicated portal below. Consumer services and authorized department operations maintain strictly isolated authentication and role permissions while sharing real-time complaint tracking.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8 mb-12">
          {/* 1. CONSUMER PORTAL CARD */}
          <div className="bg-white rounded-2xl border-2 border-blue-100 shadow-sm hover:border-blue-400 transition p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                  <UserCheck className="w-6 h-6" />
                </div>
                <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-50 text-blue-800">
                  Portal 1 · Citizens &amp; Account Holders
                </span>
              </div>
              <h3 className="text-2xl font-bold text-slate-900 mb-2">
                Electricity Consumer Portal
              </h3>
              <p className="text-sm text-slate-600 mb-5">
                For domestic, commercial, industrial, and agricultural electricity consumers to register faults, pin exact problem locations on an interactive map, and track live resolution milestones.
              </p>

              <ul className="space-y-2.5 text-sm text-slate-700 mb-7">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Automatic GPS location &amp; timestamp detection + ability to report faults at a <strong>different problem location</strong></span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>AI-assisted complaint categorization across 9 regulatory categories &amp; instant life-safety hazard escalation</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>6-stage visual progress tracker, estimated resolution window, official regulatory deadline &amp; photo uploads</span>
                </li>
              </ul>
            </div>

            <button
              onClick={() => onNavigate(hasConsumerSession ? 'consumer-portal' : 'consumer-auth')}
              className="w-full py-3.5 px-5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
            >
              <span>{hasConsumerSession ? 'Continue to Consumer Dashboard' : 'Enter Consumer Portal (Login / Register)'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* 2. ELECTRICITY PROVIDER / DEPARTMENT PORTAL CARD */}
          <div className="bg-slate-900 text-white rounded-2xl border-2 border-slate-800 shadow-md hover:border-amber-500/60 transition p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-xl bg-slate-800 text-amber-400 flex items-center justify-center">
                  <Building2 className="w-6 h-6" />
                </div>
                <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-800 text-amber-300 border border-slate-700">
                  Portal 2 · Authorized Personnel Only
                </span>
              </div>
              <h3 className="text-2xl font-bold text-white mb-2">
                Electricity Provider / Receiver Portal
              </h3>
              <p className="text-sm text-slate-300 mb-5">
                Dedicated operational command center for Circle Administrators, Complaint Officers, and Field Technicians associated with service divisions and maintenance wings.
              </p>

              <ul className="space-y-2.5 text-sm text-slate-200 mb-7">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>Explainable AI classification with confidence gating &amp; human verification feedback loop</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>Intelligent office routing, separate estimated duration vs. official SLA deadline tracking &amp; breach risk alerts</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>GIS fault map with recurring outage cluster detection, technician dispatch &amp; configurable SLA rules</span>
                </li>
              </ul>
            </div>

            <button
              onClick={() => onNavigate(hasProviderSession ? 'provider-portal' : 'provider-auth')}
              className="w-full py-3.5 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
            >
              <span>{hasProviderSession ? 'Continue to Department Command Center' : 'Authorized Employee Portal Sign-In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Architecture Pillars */}
        <div className="grid sm:grid-cols-3 gap-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center gap-2 text-blue-800 font-bold text-sm mb-1.5">
              <BrainCircuit className="w-4 h-4" />
              <span>Explainable 3-Module AI</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Modular NLP classification, geospatial department routing, and workload-calibrated resolution estimation with mandatory human verification for uncertain predictions.
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center gap-2 text-blue-800 font-bold text-sm mb-1.5">
              <MapPin className="w-4 h-4" />
              <span>Dual-Location Precision</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Separates where the consumer is physically standing from where the electrical fault actually exists—ensuring accurate jurisdiction routing and spatial outage cluster detection.
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center gap-2 text-red-700 font-bold text-sm mb-1.5">
              <Clock className="w-4 h-4" />
              <span>Life-Safety &amp; SLA Accountability</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Fallen live wires, sparking transformers, and shock hazards bypass routine confidence thresholds for immediate safety escalation alongside configurable regulatory SLA tracking.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
