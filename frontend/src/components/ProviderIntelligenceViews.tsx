import React from 'react';
import {
  BrainCircuit,
  Building2,
  Clock,
  AlertTriangle,
  ShieldAlert,
  Users,
  FileDown,
  Cpu,
  CheckCircle2,
  ArrowRight,
  MapPin,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { formatDateTime } from '../api';

interface IntelligenceProps {
  section: string;
  complaints: any[];
  metadata: any;
  dashData: any;
  healthInfo: any;
  employee: any;
  editingRules: Record<number, any>;
  setEditingRules: React.Dispatch<React.SetStateAction<Record<number, any>>>;
  ruleSaveMsg: string;
  onSaveRule: (ruleId: number) => void;
  onOpenTicket: (ticketId: string) => void;
}

export const ProviderIntelligenceViews: React.FC<IntelligenceProps> = ({
  section,
  complaints,
  metadata,
  dashData,
  healthInfo,
  employee,
  editingRules,
  setEditingRules,
  ruleSaveMsg,
  onSaveRule,
  onOpenTicket,
}) => {
  const exportCsvReport = () => {
    const headers = [
      'Ticket ID',
      'Consumer ID',
      'Category',
      'Consumer Type',
      'Division',
      'Problem Address',
      'Priority',
      'Office',
      'Est Hours',
      'Official SLA Hours',
      'Risk',
      'Status',
      'Registered At',
    ];
    const rows = complaints.map((c) => [
      c.ticket_id,
      c.consumer_account_id,
      c.final_category,
      c.consumer_category,
      c.problem_division,
      `"${String(c.problem_address || '').replace(/"/g, '""')}"`,
      c.priority,
      `"${String(c.assigned_office_name || '').replace(/"/g, '""')}"`,
      c.predicted_resolution_hours,
      c.official_sla_hours,
      c.live_risk_category,
      c.current_status,
      c.registered_at,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecms_operational_report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  /* 1. AI COMPLAINT CLASSIFICATION PAGE */
  if (section === 'ai-classification') {
    const needsVerif = complaints.filter(
      (c) => c.needs_manual_verification && !c.human_confirmed_category
    );
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6 flex flex-wrap justify-between items-center gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#239B75]">
              AI Intelligence · Module 1
            </span>
            <h1 className="heading-editorial text-3xl text-[#174C3C] mt-0.5">
              AI Complaint Classification
            </h1>
            <p className="text-xs text-[#242824]/70 mt-1">
              Review predicted regulatory categories, confidence scores, and uncertain cases flagged for officer verification.
            </p>
          </div>
          <div className="px-4 py-2.5 rounded-2xl bg-[#EFE9DC] text-xs font-semibold text-[#174C3C]">
            Pending Human Verification: <strong className="text-[#C96F50]">{needsVerif.length}</strong>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {complaints.map((c) => {
            const confPct = ((c.ai_confidence ?? 0.8) * 100).toFixed(1);
            const uncertain = c.needs_manual_verification && !c.human_confirmed_category;
            return (
              <div
                key={c.ticket_id}
                onClick={() => onOpenTicket(c.ticket_id)}
                className={`bg-white rounded-2xl border p-5 cursor-pointer hover:shadow-md transition space-y-3 ${
                  uncertain ? 'border-[#C96F50]' : 'border-[#EFE9DC]'
                }`}
              >
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-[#174C3C]">{c.ticket_id}</span>
                    <div className="font-bold text-sm text-[#242824] mt-0.5">
                      {c.ai_predicted_category || c.final_category}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      uncertain
                        ? 'bg-[#C96F50]/15 text-[#C96F50]'
                        : 'bg-[#DCE8DA] text-[#174C3C]'
                    }`}
                  >
                    {uncertain ? 'Manual Review Needed' : 'Verified / Confident'}
                  </span>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-[#242824]/65 mb-1">
                    <span>Classification Confidence</span>
                    <strong className="font-mono">{confPct}%</strong>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#EFE9DC] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#174C3C]"
                      style={{ width: `${Math.min(100, Number(confPct))}%` }}
                    />
                  </div>
                </div>

                <p className="text-xs text-[#242824]/75 line-clamp-2">“{c.description}”</p>

                <div className="flex justify-between items-center text-[11px] pt-2 border-t border-[#EFE9DC]">
                  <span className="text-[#242824]/60">
                    {c.human_confirmed_category
                      ? `Officer Confirmed: ${c.human_confirmed_category}`
                      : 'Click to verify or override category'}
                  </span>
                  <span className="font-bold text-[#174C3C] inline-flex items-center gap-1">
                    Review <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  /* 2. INTELLIGENT COMPLAINT ROUTING PAGE */
  if (section === 'ai-routing') {
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6">
          <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#239B75]">
            AI Intelligence · Module 2
          </span>
          <h1 className="heading-editorial text-3xl text-[#174C3C] mt-0.5">
            Intelligent Complaint Routing
          </h1>
          <p className="text-xs text-[#242824]/70 mt-1">
            Inspect recommended offices, subdivisions, and transparent routing reasons based on fault coordinates and category.
          </p>
        </div>

        <div className="bg-white rounded-3xl border border-[#EFE9DC] p-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#EFE9DC] text-[#242824]/55 uppercase text-[11px]">
                <th className="py-3 pr-3">Ticket</th>
                <th className="py-3 pr-3">Category</th>
                <th className="py-3 pr-3">Division</th>
                <th className="py-3 pr-3">Assigned Office</th>
                <th className="py-3 pr-3">Routing Explanation</th>
                <th className="py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE9DC]">
              {complaints.map((c) => (
                <tr key={c.ticket_id} className="hover:bg-[#F8F5ED]">
                  <td className="py-3 pr-3 font-mono font-bold text-[#174C3C]">{c.ticket_id}</td>
                  <td className="py-3 pr-3 font-semibold">{c.final_category}</td>
                  <td className="py-3 pr-3">{c.problem_division}</td>
                  <td className="py-3 pr-3 font-semibold text-[#174C3C]">
                    {c.assigned_office_name || 'Unassigned'}
                  </td>
                  <td className="py-3 pr-3 text-[#242824]/70 max-w-md">{c.routing_reason}</td>
                  <td className="py-3">
                    <button
                      onClick={() => onOpenTicket(c.ticket_id)}
                      className="font-bold text-[#C96F50] hover:underline cursor-pointer"
                    >
                      Reassign →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  /* 3. RESOLUTION-TIME PREDICTION PAGE */
  if (section === 'ai-resolution') {
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6">
          <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#239B75]">
            AI Intelligence · Module 3
          </span>
          <h1 className="heading-editorial text-3xl text-[#174C3C] mt-0.5">
            Resolution-Time Prediction vs. Official Deadlines
          </h1>
          <p className="text-xs text-[#242824]/70 mt-1">
            Estimated resolution durations are strictly separated from official regulatory SLA deadlines.
          </p>
        </div>

        <div className="bg-white rounded-3xl border border-[#EFE9DC] p-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#EFE9DC] text-[#242824]/55 uppercase text-[11px]">
                <th className="py-3 pr-3">Ticket</th>
                <th className="py-3 pr-3">Category</th>
                <th className="py-3 pr-3">Estimated Duration</th>
                <th className="py-3 pr-3">Predicted Completion</th>
                <th className="py-3 pr-3">Official SLA Deadline</th>
                <th className="py-3 pr-3">Buffer / Overrun</th>
                <th className="py-3">Estimate Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE9DC]">
              {complaints.map((c) => {
                const diff = c.predicted_vs_deadline_diff_hours ?? 0;
                return (
                  <tr
                    key={c.ticket_id}
                    onClick={() => onOpenTicket(c.ticket_id)}
                    className="hover:bg-[#F8F5ED] cursor-pointer"
                  >
                    <td className="py-3 pr-3 font-mono font-bold text-[#174C3C]">{c.ticket_id}</td>
                    <td className="py-3 pr-3 font-semibold">{c.final_category}</td>
                    <td className="py-3 pr-3 font-mono font-bold text-[#174C3C]">
                      ~{c.predicted_resolution_hours}h
                    </td>
                    <td className="py-3 pr-3 text-[#242824]/75 whitespace-nowrap">
                      {formatDateTime(c.predicted_resolution_at)}
                    </td>
                    <td className="py-3 pr-3 font-semibold text-[#783D4B] whitespace-nowrap">
                      {c.official_sla_hours}h ({formatDateTime(c.official_deadline_at)})
                    </td>
                    <td className="py-3 pr-3 font-mono font-bold">
                      <span className={diff < 0 ? 'text-[#783D4B]' : 'text-[#239B75]'}>
                        {diff >= 0 ? `+${diff}h buffer` : `${diff}h overrun`}
                      </span>
                    </td>
                    <td className="py-3 text-[11px] text-[#242824]/60 max-w-[200px] truncate">
                      {c.estimate_basis}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  /* 4. DEADLINE RISK ANALYSIS PAGE */
  if (section === 'ai-risk') {
    const active = complaints.filter((c) => c.current_status !== 'Resolved');
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6">
          <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#C96F50]">
            Proactive SLA Monitoring
          </span>
          <h1 className="heading-editorial text-3xl text-[#174C3C] mt-0.5">
            Deadline Risk Analysis
          </h1>
          <p className="text-xs text-[#242824]/70 mt-1">
            Active complaints ranked by deadline violation probability, remaining SLA countdown, and operational risk factors.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {active.map((c) => {
            const prob = Math.round((c.deadline_violation_prob ?? 0) * 100);
            const isCrit = c.live_risk_category === 'Critical / Safety Priority';
            const isHigh = c.live_risk_category === 'High Risk';
            return (
              <div
                key={c.ticket_id}
                onClick={() => onOpenTicket(c.ticket_id)}
                className={`bg-white rounded-2xl border-2 p-5 cursor-pointer hover:shadow-md transition space-y-3 ${
                  isCrit
                    ? 'border-[#783D4B]'
                    : isHigh
                    ? 'border-[#C96F50]'
                    : 'border-[#EFE9DC]'
                }`}
              >
                <div className="flex justify-between items-center">
                  <span className="font-mono text-xs font-bold text-[#174C3C]">{c.ticket_id}</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      isCrit
                        ? 'bg-[#783D4B] text-[#F8F5ED]'
                        : isHigh
                        ? 'bg-[#C96F50] text-white'
                        : 'bg-[#EFE9DC] text-[#242824]'
                    }`}
                  >
                    {c.live_risk_category}
                  </span>
                </div>
                <div className="font-bold text-sm text-[#242824]">{c.final_category}</div>
                <div className="text-xs text-[#242824]/70">
                  {c.is_overdue
                    ? `OVERDUE by ${Math.abs(c.remaining_hours_to_deadline)}h`
                    : `${c.remaining_hours_to_deadline}h remaining to official SLA`}
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-[#242824]/60">Breach Probability</span>
                    <strong className="font-mono">{prob}%</strong>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#EFE9DC] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        isCrit ? 'bg-[#783D4B]' : isHigh ? 'bg-[#C96F50]' : 'bg-[#239B75]'
                      }`}
                      style={{ width: `${prob}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  /* 5. SAFETY-CRITICAL ALERTS COMMAND PAGE */
  if (section === 'ai-safety') {
    const safetyList = complaints.filter((c) => c.is_safety_critical);
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="rounded-3xl bg-[#783D4B] text-[#F8F5ED] p-6 shadow-md">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#D6AD60]">
            <ShieldAlert className="w-4 h-4" /> Dedicated Public Safety Escalation Monitor
          </div>
          <h1 className="heading-editorial text-3xl text-[#F8F5ED] mt-1">
            Safety-Critical Electrical Alerts ({safetyList.length})
          </h1>
          <p className="text-xs text-[#F8F5ED]/80 mt-1">
            Fallen live wires, sparking conductors, and electrocution hazards bypass ordinary confidence thresholds for immediate human review and dispatch.
          </p>
        </div>

        {safetyList.length === 0 ? (
          <div className="bg-white rounded-3xl border border-[#EFE9DC] p-10 text-center text-sm text-[#242824]/60">
            No active safety-critical electrical alerts at this time.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {safetyList.map((c) => (
              <div
                key={c.ticket_id}
                onClick={() => onOpenTicket(c.ticket_id)}
                className="bg-white rounded-2xl border-2 border-[#783D4B] p-5 cursor-pointer hover:shadow-lg transition space-y-2.5"
              >
                <div className="flex justify-between items-center">
                  <span className="font-mono font-extrabold text-[#783D4B]">{c.ticket_id}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#783D4B] text-[#F8F5ED] text-[10px] font-bold">
                    {c.current_status}
                  </span>
                </div>
                <div className="text-xs font-bold text-[#783D4B]">
                  Hazards: {(c.safety_hazards || []).join(' · ') || 'Emergency Electrical Hazard'}
                </div>
                <p className="text-sm font-medium text-[#242824]">“{c.description}”</p>
                <div className="text-xs text-[#242824]/70 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#C96F50]" />
                  <span>{c.problem_address} ({c.problem_division})</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  /* 6. AREA-WISE ANALYSIS PAGE */
  if (section === 'geo-area') {
    const byDiv = dashData?.charts?.by_division || [];
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6">
          <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#239B75]">
            Geographical Intelligence
          </span>
          <h1 className="heading-editorial text-3xl text-[#174C3C] mt-0.5">
            Area-Wise &amp; Division Analysis
          </h1>
        </div>
        <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byDiv}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE9DC" />
                <XAxis dataKey="division" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Complaints" fill="#174C3C" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    );
  }

  /* 7. EMPLOYEE MANAGEMENT */
  if (section === 'admin-employees') {
    return (
      <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6 space-y-4 animate-fade-up">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#239B75]">
            Administration
          </span>
          <h1 className="heading-editorial text-3xl text-[#174C3C] mt-0.5">
            Employee Management Directory
          </h1>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#EFE9DC] text-[#242824]/55 uppercase text-[11px]">
                <th className="py-3 pr-3">Employee ID</th>
                <th className="py-3 pr-3">Name</th>
                <th className="py-3 pr-3">Role</th>
                <th className="py-3 pr-3">Official Email</th>
                <th className="py-3 pr-3">Division</th>
                <th className="py-3">Assigned Office</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE9DC]">
              {(metadata?.employees || []).map((e: any) => (
                <tr key={e.id} className="hover:bg-[#F8F5ED]">
                  <td className="py-3 pr-3 font-mono font-bold text-[#174C3C]">{e.employee_id}</td>
                  <td className="py-3 pr-3 font-semibold">{e.name}</td>
                  <td className="py-3 pr-3">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#DCE8DA] text-[#174C3C] font-bold uppercase text-[10px]">
                      {e.role}
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-[#242824]/70">{e.official_email}</td>
                  <td className="py-3 pr-3">{e.division}</td>
                  <td className="py-3 text-[#242824]/70">{e.office_name || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  /* 8. OFFICE / DIVISION MANAGEMENT */
  if (section === 'admin-offices') {
    return (
      <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6 space-y-4 animate-fade-up">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#239B75]">
            Administration
          </span>
          <h1 className="heading-editorial text-3xl text-[#174C3C] mt-0.5">
            Office &amp; Service Division Management
          </h1>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {(metadata?.offices || []).map((o: any) => (
            <div key={o.id} className="p-4 rounded-2xl bg-[#F8F5ED] border border-[#EFE9DC] space-y-1.5 text-xs">
              <div className="flex justify-between items-center">
                <span className="font-mono font-bold text-[#174C3C]">{o.code}</span>
                <span className="px-2 py-0.5 rounded-full bg-[#DCE8DA] text-[#174C3C] font-bold text-[10px]">
                  Load: {o.active_workload}
                </span>
              </div>
              <div className="font-bold text-sm text-[#242824]">{o.name}</div>
              <div className="text-[#C96F50] font-semibold">{o.office_type}</div>
              <div className="text-[#242824]/70">
                {o.division} · {o.subdivision} · Crew: {o.technician_count}
              </div>
              <div className="text-[11px] text-[#242824]/55">{o.jurisdiction_area}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  /* 9. REPORTS PAGE */
  if (section === 'admin-reports') {
    return (
      <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6 space-y-5 animate-fade-up">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#239B75]">
              Administration
            </span>
            <h1 className="heading-editorial text-3xl text-[#174C3C] mt-0.5">
              Operational &amp; SLA Compliance Reports
            </h1>
            <p className="text-xs text-[#242824]/70 mt-1">
              Export live complaint logs, SLA deadline compliance, and office routing audit trails.
            </p>
          </div>
          <button
            onClick={exportCsvReport}
            className="px-5 py-2.5 rounded-xl bg-[#174C3C] hover:bg-[#10382C] text-[#F8F5ED] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <FileDown className="w-4 h-4 text-[#D6AD60]" />
            <span>Export Operational CSV ({complaints.length} records)</span>
          </button>
        </div>

        <div className="grid sm:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-[#F8F5ED] border border-[#EFE9DC]">
            <div className="uppercase font-bold text-[#242824]/55">Avg. Actual Resolution</div>
            <div className="text-2xl font-extrabold text-[#174C3C] mt-1">
              {dashData?.performance?.avg_resolution_hours ?? 'N/A'} hrs
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-[#DCE8DA]/60 border border-[#239B75]/30">
            <div className="uppercase font-bold text-[#174C3C]">SLA Compliance Rate</div>
            <div className="text-2xl font-extrabold text-[#239B75] mt-1">
              {dashData?.performance?.sla_compliance_pct ?? 'N/A'}%
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-[#EFE9DC] border border-[#D6AD60]/40">
            <div className="uppercase font-bold text-[#242824]/65">Resolved Sample Size</div>
            <div className="text-2xl font-extrabold text-[#242824] mt-1">
              {dashData?.performance?.resolved_sample_count ?? 0}
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* 10. REGULATORY RESPONSE-TIME CONFIGURATION */
  if (section === 'admin-rules') {
    return (
      <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6 space-y-4 animate-fade-up">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#239B75]">
              Administration
            </span>
            <h1 className="heading-editorial text-3xl text-[#174C3C] mt-0.5">
              Regulatory Response-Time Configuration
            </h1>
          </div>
          {employee?.role !== 'admin' && (
            <span className="px-3 py-1 rounded-full bg-[#EFE9DC] text-[#242824]/70 text-xs font-semibold">
              Read-Only (Admin role required to edit)
            </span>
          )}
        </div>

        {ruleSaveMsg && (
          <div className="p-3 rounded-xl bg-[#DCE8DA] text-[#174C3C] text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#239B75]" /> {ruleSaveMsg}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#EFE9DC] text-[#242824]/55 uppercase">
                <th className="py-3 pr-3">Regulatory Category</th>
                <th className="py-3 pr-3">Default Team</th>
                <th className="py-3 pr-3">Urban SLA (h)</th>
                <th className="py-3 pr-3">Rural SLA (h)</th>
                <th className="py-3 pr-3">Reference</th>
                {employee?.role === 'admin' && <th className="py-3">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE9DC]">
              {Object.values(editingRules).map((r: any) => (
                <tr key={r.id}>
                  <td className="py-3 pr-3 font-bold text-[#174C3C]">{r.category_name}</td>
                  <td className="py-3 pr-3">
                    {employee?.role === 'admin' ? (
                      <input
                        type="text"
                        value={r.default_department}
                        onChange={(e) =>
                          setEditingRules({
                            ...editingRules,
                            [r.id]: { ...r, default_department: e.target.value },
                          })
                        }
                        className="w-full px-2.5 py-1.5 bg-[#F8F5ED] border border-[#EFE9DC] rounded-lg"
                      />
                    ) : (
                      r.default_department
                    )}
                  </td>
                  <td className="py-3 pr-3">
                    {employee?.role === 'admin' ? (
                      <input
                        type="number"
                        step="0.5"
                        value={r.sla_hours_urban}
                        onChange={(e) =>
                          setEditingRules({
                            ...editingRules,
                            [r.id]: { ...r, sla_hours_urban: e.target.value },
                          })
                        }
                        className="w-20 px-2 py-1.5 bg-[#F8F5ED] border border-[#EFE9DC] rounded-lg font-mono font-bold"
                      />
                    ) : (
                      <span className="font-mono font-bold">{r.sla_hours_urban}h</span>
                    )}
                  </td>
                  <td className="py-3 pr-3">
                    {employee?.role === 'admin' ? (
                      <input
                        type="number"
                        step="0.5"
                        value={r.sla_hours_rural}
                        onChange={(e) =>
                          setEditingRules({
                            ...editingRules,
                            [r.id]: { ...r, sla_hours_rural: e.target.value },
                          })
                        }
                        className="w-20 px-2 py-1.5 bg-[#F8F5ED] border border-[#EFE9DC] rounded-lg font-mono font-bold"
                      />
                    ) : (
                      <span className="font-mono font-bold">{r.sla_hours_rural}h</span>
                    )}
                  </td>
                  <td className="py-3 pr-3 text-[#242824]/70">{r.regulatory_reference}</td>
                  {employee?.role === 'admin' && (
                    <td className="py-3">
                      <button
                        onClick={() => onSaveRule(r.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#174C3C] text-[#F8F5ED] font-bold hover:bg-[#10382C] cursor-pointer"
                      >
                        Save
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  /* 11. SYSTEM SETTINGS */
  return (
    <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6 space-y-5 animate-fade-up">
      <div>
        <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#239B75]">
          Administration
        </span>
        <h1 className="heading-editorial text-3xl text-[#174C3C] mt-0.5">
          System Settings &amp; Active AI Engine Status
        </h1>
      </div>

      <div className="p-5 rounded-2xl bg-[#F8F5ED] border border-[#EFE9DC] space-y-3 text-xs">
        <div className="flex items-center gap-2 font-bold text-sm text-[#174C3C]">
          <Cpu className="w-5 h-5 text-[#239B75]" />
          <span>
            Active Inference Mode:{' '}
            {healthInfo?.trained_model_loaded
              ? 'Trained PRISM v2 LightGBM + CatBoost Ensemble'
              : 'On-Prem TF-IDF NLP Classifier + Baseline Estimator'}
          </span>
        </div>
        {healthInfo?.val_metrics && (
          <div className="grid sm:grid-cols-4 gap-3 pt-2">
            <div className="p-3 rounded-xl bg-white border border-[#EFE9DC]">
              <div className="text-[10px] uppercase text-[#242824]/55">PRISM Gate Accuracy</div>
              <div className="text-lg font-extrabold text-[#174C3C]">
                {(healthInfo.val_metrics.prism_auto_acc * 100).toFixed(1)}%
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white border border-[#EFE9DC]">
              <div className="text-[10px] uppercase text-[#242824]/55">Office Accuracy</div>
              <div className="text-lg font-extrabold text-[#174C3C]">
                {(healthInfo.val_metrics.office_accuracy * 100).toFixed(1)}%
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white border border-[#EFE9DC]">
              <div className="text-[10px] uppercase text-[#242824]/55">Complaint Macro-F1</div>
              <div className="text-lg font-extrabold text-[#174C3C]">
                {healthInfo.val_metrics.complaint_macro_f1}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white border border-[#EFE9DC]">
              <div className="text-[10px] uppercase text-[#242824]/55">PRISM Threshold (tau)</div>
              <div className="text-lg font-extrabold text-[#C96F50]">
                {healthInfo.val_metrics.prism_tau}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
