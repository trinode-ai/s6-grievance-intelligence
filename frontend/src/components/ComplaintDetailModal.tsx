import React, { useCallback, useEffect, useState } from 'react';
import {
  X,
  ShieldAlert,
  BrainCircuit,
  Building2,
  Clock,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  FileText,
  Wrench,
  Send,
  Lock,
} from 'lucide-react';
import {
  apiFetch,
  formatDateTime,
  getProviderToken,
  REGULATORY_CATEGORIES,
} from '../api';

interface ComplaintDetailModalProps {
  ticketId: string;
  employee: any;
  metadata: any;
  onClose: () => void;
  onUpdated: () => void;
}

export const ComplaintDetailModal: React.FC<ComplaintDetailModalProps> = ({
  ticketId,
  employee,
  metadata,
  onClose,
  onUpdated,
}) => {
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');

  // AI Category Verification form
  const [confirmedCategory, setConfirmedCategory] = useState('');
  const [correctionNote, setCorrectionNote] = useState('');
  const [autoReroute, setAutoReroute] = useState(true);
  const [savingCat, setSavingCat] = useState(false);

  // Assignment form
  const [officeId, setOfficeId] = useState<string>('');
  const [officerId, setOfficerId] = useState<string>('');
  const [technicianId, setTechnicianId] = useState<string>('');
  const [assignNote, setAssignNote] = useState('');
  const [savingAssign, setSavingAssign] = useState(false);

  // Status & Resolution form
  const [nextStatus, setNextStatus] = useState('');
  const [remarks, setRemarks] = useState('');
  const [actionsTaken, setActionsTaken] = useState('');
  const [resolutionSummary, setResolutionSummary] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [savingStatus, setSavingStatus] = useState(false);

  const canManageRouting = employee?.role === 'admin' || employee?.role === 'officer';

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch(
        `/api/provider/complaints/${ticketId}`,
        {},
        'provider'
      );
      setDetail(data);
      const c = data.complaint;
      setConfirmedCategory(c.final_category);
      setOfficeId(c.assigned_office_id ? String(c.assigned_office_id) : '');
      setOfficerId(c.assigned_officer_id ? String(c.assigned_officer_id) : '');
      setTechnicianId(c.assigned_technician_id ? String(c.assigned_technician_id) : '');
      setNextStatus(c.current_status);
      setActionsTaken(c.actions_taken || '');
      setResolutionSummary(c.resolution_summary || '');
    } catch (err: any) {
      setActionErr(err.message);
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleVerifyCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionErr('');
    setActionMsg('');
    setSavingCat(true);
    try {
      const res = await apiFetch(
        `/api/provider/complaints/${ticketId}/verify-category`,
        {
          method: 'POST',
          body: JSON.stringify({
            confirmed_category: confirmedCategory,
            correction_note: correctionNote,
            auto_reroute: autoReroute,
          }),
        },
        'provider'
      );
      setActionMsg(res.message);
      setCorrectionNote('');
      await loadDetail();
      onUpdated();
    } catch (err: any) {
      setActionErr(err.message);
    } finally {
      setSavingCat(false);
    }
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionErr('');
    setActionMsg('');
    setSavingAssign(true);
    try {
      const res = await apiFetch(
        `/api/provider/complaints/${ticketId}/assign`,
        {
          method: 'POST',
          body: JSON.stringify({
            office_id: officeId || null,
            officer_id: officerId || null,
            technician_id: technicianId || null,
            assignment_note: assignNote,
          }),
        },
        'provider'
      );
      setActionMsg(res.message);
      setAssignNote('');
      await loadDetail();
      onUpdated();
    } catch (err: any) {
      setActionErr(err.message);
    } finally {
      setSavingAssign(false);
    }
  };

  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionErr('');
    setActionMsg('');
    setSavingStatus(true);
    try {
      const fd = new FormData();
      fd.append('status', nextStatus);
      fd.append('remarks', remarks);
      fd.append('actions_taken', actionsTaken);
      fd.append('resolution_summary', resolutionSummary);
      fd.append('is_internal', isInternal ? 'true' : 'false');
      if (reportFile) fd.append('attachment', reportFile);

      const res = await apiFetch(
        `/api/provider/complaints/${ticketId}/status`,
        { method: 'POST', body: fd },
        'provider'
      );
      setActionMsg(res.message);
      setRemarks('');
      setReportFile(null);
      await loadDetail();
      onUpdated();
    } catch (err: any) {
      setActionErr(err.message);
    } finally {
      setSavingStatus(false);
    }
  };

  const handleManualSafetyEscalation = async () => {
    const note = window.prompt(
      'Enter safety hazard details for immediate emergency escalation:',
      'Live electrical conductor / public electrocution risk identified'
    );
    if (!note) return;
    setActionErr('');
    try {
      const res = await apiFetch(
        `/api/provider/complaints/${ticketId}/safety-escalate`,
        {
          method: 'POST',
          body: JSON.stringify({ hazard_note: note }),
        },
        'provider'
      );
      setActionMsg(res.message);
      await loadDetail();
      onUpdated();
    } catch (err: any) {
      setActionErr(err.message);
    }
  };

  const tokenQuery = getProviderToken()
    ? `?token=${encodeURIComponent(getProviderToken()!)}`
    : '';

  const officersList = (metadata?.employees || []).filter(
    (e: any) => e.role === 'officer' || e.role === 'admin'
  );
  const techniciansList = (metadata?.employees || []).filter(
    (e: any) => e.role === 'technician'
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-start justify-center overflow-y-auto p-3 sm:p-6">
      <div className="bg-[#F8F5ED] rounded-3xl border border-[#EFE9DC] shadow-2xl max-w-6xl w-full my-4 overflow-hidden animate-fade-up">
        {/* Top Bar */}
        <div className="bg-[#174C3C] text-[#F8F5ED] px-6 py-4 flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <span className="font-mono text-lg font-extrabold text-[#D6AD60]">
              {ticketId}
            </span>
            {detail?.complaint && (
              <>
                <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-xs font-semibold">
                  {detail.complaint.current_status}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                    detail.complaint.live_risk_category === 'Critical / Safety Priority'
                      ? 'bg-[#783D4B] text-[#F8F5ED]'
                      : detail.complaint.live_risk_category === 'High Risk'
                      ? 'bg-[#C96F50] text-white'
                      : detail.complaint.live_risk_category === 'Medium Risk'
                      ? 'bg-[#D6AD60] text-[#242824]'
                      : 'bg-[#239B75] text-white'
                  }`}
                >
                  {detail.complaint.live_risk_category}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {detail?.complaint && !detail.complaint.is_safety_critical && (
              <button
                type="button"
                onClick={handleManualSafetyEscalation}
                className="px-3 py-1.5 rounded-xl bg-[#783D4B] hover:bg-[#5E2E3A] text-[#F8F5ED] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-[#D6AD60]" />
                <span>Escalate as Life-Safety Hazard</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#F8F5ED] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {loading || !detail?.complaint ? (
          <div className="p-12 text-center text-sm text-slate-500">
            Loading complete complaint intelligence record...
          </div>
        ) : (
          (() => {
            const c = detail.complaint;
            const ai = detail.ai_prediction;

            return (
              <div className="p-6 space-y-6">
                {actionMsg && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>{actionMsg}</span>
                  </div>
                )}
                {actionErr && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-red-900 text-xs font-bold">
                    {actionErr}
                  </div>
                )}

                {/* Dedicated Critical Safety Escalation Alert */}
                {c.is_safety_critical ? (
                  <div className="p-4 rounded-xl bg-red-50 border-2 border-red-500 text-red-950 flex items-start gap-3">
                    <ShieldAlert className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <div className="font-extrabold text-sm text-red-800 uppercase">
                        CRITICAL PUBLIC SAFETY ESCALATION — IMMEDIATE HUMAN &amp; FIELD ACTION REQUIRED
                      </div>
                      <p className="mt-0.5 font-medium">
                        Detected Hazards: <strong>{c.safety_hazards?.join(' · ') || 'Life-threatening electrical fault'}</strong>. Safety priority overrides routine confidence gating.
                      </p>
                    </div>
                  </div>
                ) : null}

                {/* Consumer & Dual-Location Overview */}
                <div className="grid md:grid-cols-3 gap-4">
                  <div className="md:col-span-2 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex flex-wrap justify-between text-xs text-slate-500">
                      <span>
                        Consumer: <strong className="text-slate-900">{c.consumer_name}</strong> ({c.consumer_account_id} · {c.consumer_category})
                      </span>
                      <span>Registered: {formatDateTime(c.registered_at)}</span>
                    </div>
                    <div className="text-xs text-slate-500">
                      Contact: {c.consumer_mobile} · {c.consumer_email}
                    </div>
                    <div className="pt-2 border-t border-slate-200 text-sm text-slate-900 font-medium">
                      “{c.description}”
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-200 text-xs space-y-1.5">
                    <div className="font-bold uppercase text-amber-900 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-red-600" />
                      <span>Actual Problem Location</span>
                    </div>
                    <div className="font-bold text-slate-900 text-sm">
                      {c.problem_address}
                    </div>
                    <div className="text-slate-600">
                      Division: <strong>{c.problem_division}</strong> ({c.segment_rural_urban})
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      Fault GPS: {Number(c.problem_lat).toFixed(5)}, {Number(c.problem_lng).toFixed(5)}
                    </div>
                    {c.is_different_location ? (
                      <div className="mt-1 p-2 rounded bg-amber-100 text-amber-950 text-[11px]">
                        <strong>Remote Report:</strong> Consumer reported from{' '}
                        {c.consumer_curr_address || 'a different physical location'}.
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* 3 AI Architecture Modules Grid */}
                <div className="grid lg:grid-cols-3 gap-5">
                  {/* MODULE 1: AI Classification & Human Verification */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-blue-900">
                        <BrainCircuit className="w-4 h-4" />
                        <span>Module 1 · AI Classification</span>
                      </div>
                      {c.needs_manual_verification ? (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                          VERIFY REQUIRED
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          VERIFIED
                        </span>
                      )}
                    </div>

                    {ai && (
                      <div className="text-xs space-y-2">
                        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                          <div className="text-[11px] text-slate-500">
                            Original AI Prediction
                          </div>
                          <div className="font-bold text-slate-900">
                            {ai.predicted_category} ({(ai.confidence_score * 100).toFixed(1)}% conf)
                          </div>
                          {ai.human_confirmed_category && (
                            <div className="mt-1 pt-1 border-t border-slate-200 text-emerald-800 font-semibold">
                              Human Confirmed: {ai.human_confirmed_category}
                              {ai.corrected_by_name ? ` (by ${ai.corrected_by_name})` : ''}
                            </div>
                          )}
                        </div>

                        {/* Top-3 Probabilities */}
                        <div className="space-y-1">
                          {ai.top_probabilities?.map((tp: any) => (
                            <div key={tp.category} className="flex items-center justify-between text-[11px]">
                              <span className="truncate text-slate-700 max-w-[180px]">
                                {tp.category}
                              </span>
                              <span className="font-mono font-semibold text-slate-900">
                                {(tp.probability * 100).toFixed(1)}%
                              </span>
                            </div>
                          ))}
                        </div>

                        <p className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded border border-slate-100">
                          <strong>Explainability:</strong> {ai.explanation_text}
                        </p>
                      </div>
                    )}

                    {canManageRouting && (
                      <form onSubmit={handleVerifyCategory} className="pt-2 border-t border-slate-100 space-y-2">
                        <label className="block text-[11px] font-bold uppercase text-slate-600">
                          Officer Confirm / Correct Category
                        </label>
                        <select
                          value={confirmedCategory}
                          onChange={(e) => setConfirmedCategory(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          {REGULATORY_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={correctionNote}
                          onChange={(e) => setCorrectionNote(e.target.value)}
                          placeholder="Verification or correction note..."
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                        />
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
                          <input
                            type="checkbox"
                            checked={autoReroute}
                            onChange={(e) => setAutoReroute(e.target.checked)}
                          />
                          Auto-recommend office if category changes
                        </label>
                        <button
                          type="submit"
                          disabled={savingCat}
                          className="w-full py-1.5 px-3 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
                        >
                          {savingCat ? 'Saving...' : 'Confirm / Save Human Category'}
                        </button>
                      </form>
                    )}
                  </div>

                  {/* MODULE 2: Intelligent Routing & Assignment */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-blue-900">
                      <Building2 className="w-4 h-4" />
                      <span>Module 2 · Intelligent Routing</span>
                    </div>

                    <div className="text-xs space-y-1.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div>
                        <span className="text-slate-500">Current Office:</span>{' '}
                        <strong className="text-slate-900">{c.assigned_office_name || 'Unassigned'}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Officer:</span>{' '}
                        <strong>{c.assigned_officer_name || 'Not yet claimed'}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Field Technician:</span>{' '}
                        <strong>{c.assigned_technician_name || 'Not yet dispatched'}</strong>
                      </div>
                      <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                        <strong>Routing Reason:</strong> {c.routing_reason}
                      </p>
                    </div>

                    {canManageRouting ? (
                      <form onSubmit={handleSaveAssignment} className="space-y-2 text-xs">
                        <div>
                          <label className="block text-[11px] font-bold uppercase text-slate-600 mb-0.5">
                            Assign / Reassign Office
                          </label>
                          <select
                            value={officeId}
                            onChange={(e) => setOfficeId(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            {(metadata?.offices || []).map((o: any) => (
                              <option key={o.id} value={o.id}>
                                [{o.division}] {o.name} (Load: {o.active_workload})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-0.5">
                              Officer
                            </label>
                            <select
                              value={officerId}
                              onChange={(e) => setOfficerId(e.target.value)}
                              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                            >
                              <option value="">-- Select --</option>
                              {officersList.map((o: any) => (
                                <option key={o.id} value={o.id}>
                                  {o.name} ({o.division})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-0.5">
                              Field Technician
                            </label>
                            <select
                              value={technicianId}
                              onChange={(e) => setTechnicianId(e.target.value)}
                              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                            >
                              <option value="">-- Dispatch Tech --</option>
                              {techniciansList.map((t: any) => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={assignNote}
                          onChange={(e) => setAssignNote(e.target.value)}
                          placeholder="Dispatch / reassignment instruction..."
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                        />
                        <button
                          type="submit"
                          disabled={savingAssign}
                          className="w-full py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-bold cursor-pointer"
                        >
                          {savingAssign ? 'Updating...' : 'Save Assignment & Dispatch'}
                        </button>
                      </form>
                    ) : (
                      <div className="text-[11px] text-slate-500 italic">
                        Routing reassignment is restricted to Complaint Officers and Administrators.
                      </div>
                    )}
                  </div>

                  {/* MODULE 3: Separate Estimated Resolution vs Official Regulatory Deadline */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-blue-900">
                      <Clock className="w-4 h-4" />
                      <span>Module 3 · SLA &amp; Breach Risk</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200">
                        <div className="text-[10px] font-bold uppercase text-blue-800">
                          Estimated Duration
                        </div>
                        <div className="text-base font-extrabold text-blue-950 mt-0.5">
                          ~{c.predicted_resolution_hours}h
                        </div>
                        <div className="text-[10px] text-blue-800">
                          {formatDateTime(c.predicted_resolution_at)}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300">
                        <div className="text-[10px] font-bold uppercase text-amber-900">
                          Official SLA Deadline
                        </div>
                        <div className="text-base font-extrabold text-amber-950 mt-0.5">
                          {c.official_sla_hours}h
                        </div>
                        <div className="text-[10px] text-amber-900">
                          {formatDateTime(c.official_deadline_at)}
                        </div>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Est. vs Official Margin:</span>
                        <strong
                          className={
                            c.predicted_vs_deadline_diff_hours < 0
                              ? 'text-red-700'
                              : 'text-emerald-700'
                          }
                        >
                          {c.predicted_vs_deadline_diff_hours >= 0
                            ? `+${c.predicted_vs_deadline_diff_hours}h buffer before SLA`
                            : `${c.predicted_vs_deadline_diff_hours}h projected overrun`}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Live SLA Countdown:</span>
                        <strong className={c.is_overdue ? 'text-red-700' : 'text-slate-900'}>
                          {c.current_status === 'Resolved'
                            ? `Resolved in ${c.actual_resolution_hours}h`
                            : c.is_overdue
                            ? `OVERDUE by ${Math.abs(c.remaining_hours_to_deadline)}h`
                            : `${c.remaining_hours_to_deadline}h remaining`}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Breach Risk Score:</span>
                        <strong>{(c.deadline_violation_prob * 100).toFixed(0)}%</strong>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-600 space-y-1">
                      <div className="font-bold text-slate-700">Risk &amp; Estimate Basis:</div>
                      <p className="text-[10px] text-slate-500">{c.estimate_basis}</p>
                      {ai?.risk_factors?.map((rf: string, idx: number) => (
                        <div key={idx} className="flex items-start gap-1 text-[11px]">
                          <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0 mt-0.5" />
                          <span>{rf}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Investigation, Field Report & Resolution Action Workspace + Audit Log */}
                <div className="grid lg:grid-cols-2 gap-6 pt-2 border-t border-slate-200">
                  <form
                    onSubmit={handleStatusUpdate}
                    className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-800">
                      <Wrench className="w-4 h-4 text-blue-700" />
                      <span>Update Status, Field Inspection &amp; Final Resolution</span>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Lifecycle Status
                        </label>
                        <select
                          value={nextStatus}
                          onChange={(e) => setNextStatus(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                        >
                          <option value="AI Classified">AI Classified</option>
                          <option value="Assigned to Office">Assigned to Office</option>
                          <option value="Under Investigation">Under Investigation</option>
                          <option value="Technician Assigned">Technician Assigned</option>
                          <option value="Resolved">Resolved</option>
                          <option value="Reopened">Reopened</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Inspection Report / Photo
                        </label>
                        <input
                          type="file"
                          accept=".png,.jpg,.jpeg,.webp,.pdf"
                          onChange={(e) => setReportFile(e.target.files?.[0] || null)}
                          className="w-full text-xs file:mr-2 file:py-1.5 file:px-2.5 file:rounded file:border-0 file:bg-white file:text-slate-800 file:font-semibold"
                        />
                      </div>
                    </div>

                    <div className="text-xs">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Remarks / Field Observation Notes
                      </label>
                      <textarea
                        rows={2}
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                        placeholder="Enter inspection findings, consumer contact notes, or internal dispatch remarks..."
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Technical Actions Taken
                        </label>
                        <input
                          type="text"
                          value={actionsTaken}
                          onChange={(e) => setActionsTaken(e.target.value)}
                          placeholder="e.g., Replaced 11kV DO fuse & tested phase voltage"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Final Resolution Details {nextStatus === 'Resolved' ? '*' : ''}
                        </label>
                        <input
                          type="text"
                          required={nextStatus === 'Resolved'}
                          value={resolutionSummary}
                          onChange={(e) => setResolutionSummary(e.target.value)}
                          placeholder="Required when marking Resolved"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-between items-center gap-3 pt-1">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isInternal}
                          onChange={(e) => setIsInternal(e.target.checked)}
                        />
                        <Lock className="w-3.5 h-3.5 text-slate-500" />
                        <span>Internal department remark only (hide from consumer)</span>
                      </label>

                      <button
                        type="submit"
                        disabled={savingStatus}
                        className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{savingStatus ? 'Recording...' : 'Record Action & Update'}</span>
                      </button>
                    </div>
                  </form>

                  {/* Complete Timestamped Audit Log */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-white max-h-80 overflow-y-auto">
                    <div className="text-xs font-bold uppercase text-slate-700 mb-3">
                      Timestamped Activity &amp; Audit Trail ({detail.history?.length || 0})
                    </div>
                    <div className="space-y-3">
                      {detail.history?.map((h: any) => (
                        <div
                          key={h.id}
                          className="pl-4 border-l-2 border-slate-300 text-xs relative"
                        >
                          <span className="w-2 h-2 rounded-full bg-slate-700 absolute -left-[5px] top-1.5" />
                          <div className="flex justify-between text-[11px] text-slate-500">
                            <span className="font-semibold text-slate-700">
                              {h.actor_type} · {h.actor_name}
                              {h.is_internal ? (
                                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px]">
                                  INTERNAL
                                </span>
                              ) : null}
                            </span>
                            <span>{formatDateTime(h.created_at)}</span>
                          </div>
                          <div className="font-bold text-slate-900 mt-0.5">
                            {h.action_title}
                          </div>
                          {h.remarks && (
                            <p className="text-slate-600 mt-0.5">{h.remarks}</p>
                          )}
                          {h.attachment_path && (
                            <a
                              href={`/api/uploads/${h.attachment_path}${tokenQuery}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 mt-1 text-blue-700 font-semibold hover:underline"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>{h.attachment_name || 'Inspection Attachment'}</span>
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()
        )}
      </div>
    </div>
  );
};
