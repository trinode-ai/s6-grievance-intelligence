import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  BarChart3,
  ListFilter,
  Map as MapIcon,
  Settings,
  LogOut,
  ShieldAlert,
  AlertTriangle,
  RefreshCw,
  Search,
  Clock,
  CheckCircle2,
  BrainCircuit,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import {
  apiFetch,
  formatDateTime,
  REGULATORY_CATEGORIES,
  setProviderToken,
} from '../api';
import { ComplaintDetailModal } from './ComplaintDetailModal';
import { GisCluster, GisMarker, ProviderGisMap } from './ProviderGisMap';

interface ProviderPortalProps {
  employee: any;
  onLogout: () => void;
  onBackToGateway: () => void;
}

type ProviderTab = 'dashboard' | 'complaints' | 'map' | 'rules';

export const ProviderPortal: React.FC<ProviderPortalProps> = ({
  employee,
  onLogout,
  onBackToGateway,
}) => {
  const [tab, setTab] = useState<ProviderTab>('dashboard');
  const [metadata, setMetadata] = useState<any>(null);
  const [dashData, setDashData] = useState<any>(null);
  const [trendRange, setTrendRange] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [dashDivision, setDashDivision] = useState<string>('ALL');

  // Complaint Management Table filters
  const [complaints, setComplaints] = useState<any[]>([]);
  const [loadingTable, setLoadingTable] = useState(false);
  const [q, setQ] = useState('');
  const [fCategory, setFCategory] = useState('ALL');
  const [fDivision, setFDivision] = useState(
    employee?.role === 'officer' ? employee.division : 'ALL'
  );
  const [fConsumerCat, setFConsumerCat] = useState('ALL');
  const [fPriority, setFPriority] = useState('ALL');
  const [fStatus, setFStatus] = useState('ALL');
  const [fRisk, setFRisk] = useState('ALL');
  const [fDateFrom, setFDateFrom] = useState('');
  const [fDateTo, setFDateTo] = useState('');
  const [fNeedsVerif, setFNeedsVerif] = useState(false);
  const [fOnlyMine, setFOnlyMine] = useState(employee?.role === 'technician');

  // GIS Map state
  const [mapMarkers, setMapMarkers] = useState<GisMarker[]>([]);
  const [mapClusters, setMapClusters] = useState<GisCluster[]>([]);
  const [mapCategory, setMapCategory] = useState('ALL');
  const [mapStatus, setMapStatus] = useState('ALL');
  const [mapDivision, setMapDivision] = useState('ALL');
  const [focusCoords, setFocusCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Selected ticket modal
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);

  // SLA Rules editing state (Admin)
  const [editingRules, setEditingRules] = useState<Record<number, any>>({});
  const [ruleSaveMsg, setRuleSaveMsg] = useState('');

  const loadMetadata = useCallback(async () => {
    try {
      const m = await apiFetch('/api/provider/metadata', {}, 'provider');
      setMetadata(m);
      const rMap: Record<number, any> = {};
      (m.rules || []).forEach((r: any) => {
        rMap[r.id] = { ...r };
      });
      setEditingRules(rMap);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      const d = await apiFetch(
        `/api/provider/dashboard?division=${encodeURIComponent(dashDivision)}`,
        {},
        'provider'
      );
      setDashData(d);
    } catch (err) {
      console.error(err);
    }
  }, [dashDivision]);

  const loadComplaints = useCallback(async () => {
    setLoadingTable(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (fCategory !== 'ALL') params.set('category', fCategory);
      if (fDivision !== 'ALL') params.set('division', fDivision);
      if (fConsumerCat !== 'ALL') params.set('consumer_category', fConsumerCat);
      if (fPriority !== 'ALL') params.set('priority', fPriority);
      if (fStatus !== 'ALL') params.set('status', fStatus);
      if (fRisk !== 'ALL') params.set('risk', fRisk);
      if (fDateFrom) params.set('date_from', fDateFrom);
      if (fDateTo) params.set('date_to', fDateTo);
      if (fNeedsVerif) params.set('needs_verification', '1');
      if (fOnlyMine) params.set('only_mine', '1');

      const rows = await apiFetch(
        `/api/provider/complaints?${params.toString()}`,
        {},
        'provider'
      );
      setComplaints(rows);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingTable(false);
    }
  }, [
    q,
    fCategory,
    fDivision,
    fConsumerCat,
    fPriority,
    fStatus,
    fRisk,
    fDateFrom,
    fDateTo,
    fNeedsVerif,
    fOnlyMine,
  ]);

  const loadMapData = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (mapCategory !== 'ALL') params.set('category', mapCategory);
      if (mapStatus !== 'ALL') params.set('status', mapStatus);
      if (mapDivision !== 'ALL') params.set('division', mapDivision);
      const res = await apiFetch(
        `/api/provider/map?${params.toString()}`,
        {},
        'provider'
      );
      setMapMarkers(res.markers || []);
      setMapClusters(res.clusters || []);
    } catch (err) {
      console.error(err);
    }
  }, [mapCategory, mapStatus, mapDivision]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (tab === 'complaints') loadComplaints();
  }, [tab, loadComplaints]);

  useEffect(() => {
    if (tab === 'map') loadMapData();
  }, [tab, loadMapData]);

  const refreshAll = () => {
    loadMetadata();
    loadDashboard();
    if (tab === 'complaints') loadComplaints();
    if (tab === 'map') loadMapData();
  };

  const handleSaveRule = async (ruleId: number) => {
    setRuleSaveMsg('');
    const r = editingRules[ruleId];
    try {
      const res = await apiFetch(
        `/api/provider/rules/${ruleId}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            sla_hours_urban: r.sla_hours_urban,
            sla_hours_rural: r.sla_hours_rural,
            default_department: r.default_department,
            regulatory_reference: r.regulatory_reference,
          }),
        },
        'provider'
      );
      setRuleSaveMsg(res.message);
      loadMetadata();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const stats = dashData?.stats || {};
  const perf = dashData?.performance || {};

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Department Command Header */}
      <header className="bg-slate-950 text-white border-b border-slate-800 sticky top-0 z-30">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToGateway}
              className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center cursor-pointer"
              title="Portal Gateway"
            >
              <Building2 className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm sm:text-base tracking-tight">
                  DISCOM Operations &amp; Receiver Command Center
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-extrabold uppercase">
                  {employee?.role}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {employee?.name} ({employee?.employee_id}) · {employee?.division}
                {employee?.office_name ? ` · ${employee.office_name}` : ''}
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setTab('dashboard')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'dashboard'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Dashboard &amp; Analytics</span>
            </button>
            <button
              onClick={() => setTab('complaints')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'complaints'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <ListFilter className="w-4 h-4" />
              <span>Complaint Management</span>
              {stats.needs_verification_count > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px]">
                  {stats.needs_verification_count}
                </span>
              )}
            </button>
            <button
              onClick={() => setTab('map')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'map'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <MapIcon className="w-4 h-4" />
              <span>GIS Fault Map &amp; Clusters</span>
            </button>
            <button
              onClick={() => setTab('rules')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'rules'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Settings className="w-4 h-4" />
              <span>Regulatory SLA Rules</span>
            </button>
            <button
              onClick={refreshAll}
              className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 cursor-pointer"
              title="Refresh Live Data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                setProviderToken(null);
                onLogout();
              }}
              className="p-2 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-red-400 cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </nav>
        </div>
      </header>

      <main className="max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6 flex-1 space-y-6">
        {/* ========================================================= */}
        {/* TAB 1: MAIN OPERATIONAL DASHBOARD & ANALYTICS             */}
        {/* ========================================================= */}
        {tab === 'dashboard' && (
          <div className="space-y-6">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h1 className="text-xl font-extrabold text-slate-900">
                  Real-Time Grievance &amp; SLA Operations Overview
                </h1>
                <p className="text-xs text-slate-500">
                  All statistics and charts reflect live database records—zero synthetic accuracy metrics.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-600">Division Scope:</span>
                <select
                  value={dashDivision}
                  onChange={(e) => setDashDivision(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  <option value="ALL">All Service Divisions</option>
                  <option value="Bhubaneswar Central">Bhubaneswar Central</option>
                  <option value="Cuttack City">Cuttack City</option>
                  <option value="Khordha Rural">Khordha Rural</option>
                  <option value="Puri Coastal">Puri Coastal</option>
                </select>
              </div>
            </div>

            {/* 9 Real-Time Operational KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-3">
              <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">Total Received</div>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">
                  {stats.total_complaints ?? '—'}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-blue-200 p-3.5">
                <div className="text-[10px] font-bold uppercase text-blue-700">New Intake</div>
                <div className="text-2xl font-extrabold text-blue-700 mt-1">
                  {stats.new_complaints ?? '—'}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-amber-200 p-3.5">
                <div className="text-[10px] font-bold uppercase text-amber-700">Pending</div>
                <div className="text-2xl font-extrabold text-amber-600 mt-1">
                  {stats.pending_complaints ?? '—'}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-indigo-200 p-3.5">
                <div className="text-[10px] font-bold uppercase text-indigo-700">Investigating</div>
                <div className="text-2xl font-extrabold text-indigo-700 mt-1">
                  {stats.under_investigation ?? '—'}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-emerald-200 p-3.5">
                <div className="text-[10px] font-bold uppercase text-emerald-700">Resolved</div>
                <div className="text-2xl font-extrabold text-emerald-600 mt-1">
                  {stats.resolved_complaints ?? '—'}
                </div>
              </div>
              <div className="bg-white rounded-xl border-2 border-red-300 p-3.5">
                <div className="text-[10px] font-bold uppercase text-red-700">Overdue SLA</div>
                <div className="text-2xl font-extrabold text-red-600 mt-1">
                  {stats.overdue_complaints ?? '—'}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-orange-300 p-3.5">
                <div className="text-[10px] font-bold uppercase text-orange-700">High Priority</div>
                <div className="text-2xl font-extrabold text-orange-600 mt-1">
                  {stats.high_priority_complaints ?? '—'}
                </div>
              </div>
              <div className="bg-red-600 text-white rounded-xl p-3.5 shadow-sm">
                <div className="text-[10px] font-bold uppercase text-red-100">Safety-Critical</div>
                <div className="text-2xl font-extrabold mt-1">
                  {stats.safety_critical_complaints ?? '—'}
                </div>
              </div>
              <div className="bg-amber-50 rounded-xl border border-amber-400 p-3.5">
                <div className="text-[10px] font-bold uppercase text-amber-900">Deadline Risk</div>
                <div className="text-2xl font-extrabold text-amber-800 mt-1">
                  {stats.at_risk_complaints ?? '—'}
                </div>
              </div>
            </div>

            {/* Active Safety, Overdue & SLA Breach Risk Alerts */}
            {dashData?.alerts?.length > 0 && (
              <div className="bg-white rounded-2xl border border-red-200 p-5">
                <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-red-800">
                    <ShieldAlert className="w-5 h-5 text-red-600" />
                    <span>Proactive Safety Escalations &amp; Deadline Violation Alerts</span>
                  </div>
                  {stats.needs_verification_count > 0 && (
                    <button
                      onClick={() => {
                        setFNeedsVerif(true);
                        setTab('complaints');
                      }}
                      className="px-3 py-1 rounded-lg bg-amber-100 text-amber-950 text-xs font-bold hover:bg-amber-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <BrainCircuit className="w-3.5 h-3.5" />
                      <span>
                        {stats.needs_verification_count} Uncertain / Safety AI Classifications Awaiting Officer Verification
                      </span>
                    </button>
                  )}
                </div>

                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {dashData.alerts.map((al: any, i: number) => (
                    <div
                      key={i}
                      onClick={() => setActiveTicketId(al.ticket_id)}
                      className={`p-3 rounded-xl border cursor-pointer transition hover:shadow-sm ${
                        al.severity === 'critical'
                          ? 'bg-red-50 border-red-400 text-red-950'
                          : al.severity === 'high'
                          ? 'bg-orange-50 border-orange-300 text-orange-950'
                          : 'bg-amber-50 border-amber-300 text-amber-950'
                      }`}
                    >
                      <div className="flex justify-between items-center text-xs font-extrabold">
                        <span>{al.title}</span>
                        <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-white/70">
                          {al.division}
                        </span>
                      </div>
                      <p className="text-xs mt-1 line-clamp-2">{al.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Resolution Performance Card + Trends Chart */}
            <div className="grid lg:grid-cols-3 gap-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
                <div>
                  <h2 className="text-sm font-bold uppercase text-slate-500 mb-4">
                    Resolution &amp; SLA Deadline Performance
                  </h2>
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500 font-semibold">
                        Average Actual Resolution Time
                      </div>
                      <div className="text-3xl font-extrabold text-slate-900 mt-1">
                        {perf.avg_resolution_hours !== null && perf.avg_resolution_hours !== undefined
                          ? `${perf.avg_resolution_hours} hrs`
                          : 'No resolved logs yet'}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        Computed across {perf.resolved_sample_count ?? 0} resolved complaint(s)
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                      <div className="text-xs text-emerald-800 font-semibold">
                        Resolved Within Official Regulatory Deadline
                      </div>
                      <div className="text-3xl font-extrabold text-emerald-700 mt-1">
                        {perf.sla_compliance_pct !== null && perf.sla_compliance_pct !== undefined
                          ? `${perf.sla_compliance_pct}%`
                          : 'N/A'}
                      </div>
                      <div className="w-full h-2.5 bg-emerald-200 rounded-full mt-2 overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 rounded-full"
                          style={{ width: `${perf.sla_compliance_pct || 0}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 mt-4">
                  Metrics reflect actual database timestamps (`resolved_at` vs `official_deadline_at`).
                </p>
              </div>

              {/* Complaint Intake vs Resolution Trend Chart */}
              <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
                <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
                  <h2 className="text-sm font-bold uppercase text-slate-500">
                    Complaint Intake vs. Resolution Trends
                  </h2>
                  <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-xs">
                    {(['daily', 'weekly', 'monthly'] as const).map((tr) => (
                      <button
                        key={tr}
                        onClick={() => setTrendRange(tr)}
                        className={`px-2.5 py-1 rounded-md font-semibold capitalize cursor-pointer ${
                          trendRange === tr
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {tr}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dashData?.charts?.trends?.[trendRange] || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Area
                        type="monotone"
                        dataKey="received"
                        name="Complaints Received"
                        stroke="#1d4ed8"
                        fill="#93c5fd"
                        fillOpacity={0.45}
                      />
                      <Area
                        type="monotone"
                        dataKey="resolved"
                        name="Complaints Resolved"
                        stroke="#15803d"
                        fill="#86efac"
                        fillOpacity={0.45}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Category & Geographical Division Charts */}
            <div className="grid lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <h2 className="text-sm font-bold uppercase text-slate-500 mb-4">
                  Complaints by Regulatory Category
                </h2>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={dashData?.charts?.by_category || []}
                      margin={{ left: 30, right: 16 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis
                        type="category"
                        dataKey="category"
                        width={165}
                        tick={{ fontSize: 11 }}
                      />
                      <Tooltip />
                      <Bar dataKey="count" name="Complaints" fill="#1e3a8a" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <h2 className="text-sm font-bold uppercase text-slate-500 mb-4">
                  Complaints by Geographical Service Division
                </h2>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dashData?.charts?.by_division || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="division" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Complaints" fill="#d97706" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 2: SEARCHABLE & FILTERABLE COMPLAINT MANAGEMENT TABLE */}
        {/* ========================================================= */}
        {tab === 'complaints' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h1 className="text-lg font-extrabold text-slate-900">
                  Incoming Complaints &amp; SLA Triage Queue
                </h1>
                <p className="text-xs text-slate-500">
                  Click any complaint row to verify AI classification, reassign office/technician, upload inspection reports, or resolve.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-1.5 font-semibold text-amber-900 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fNeedsVerif}
                    onChange={(e) => setFNeedsVerif(e.target.checked)}
                  />
                  <span>Needs Officer AI Verification</span>
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fOnlyMine}
                    onChange={(e) => setFOnlyMine(e.target.checked)}
                  />
                  <span>Assigned to Me</span>
                </label>
              </div>
            </div>

            {/* Multi-Filter Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
              <div className="col-span-2 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search Ticket ID, Consumer ID, location..."
                  className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <select
                value={fCategory}
                onChange={(e) => setFCategory(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">All Categories</option>
                {REGULATORY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={fDivision}
                onChange={(e) => setFDivision(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">All Divisions</option>
                <option value="Bhubaneswar Central">Bhubaneswar Central</option>
                <option value="Cuttack City">Cuttack City</option>
                <option value="Khordha Rural">Khordha Rural</option>
                <option value="Puri Coastal">Puri Coastal</option>
              </select>

              <select
                value={fConsumerCat}
                onChange={(e) => setFConsumerCat(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">All Consumer Types</option>
                <option value="Domestic">Domestic</option>
                <option value="Commercial">Commercial</option>
                <option value="Industrial">Industrial</option>
                <option value="Agricultural">Agricultural</option>
                <option value="Institutional / Essential Services">Institutional</option>
              </select>

              <select
                value={fPriority}
                onChange={(e) => setFPriority(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">All Priorities</option>
                <option value="Critical / Safety">Critical / Safety</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>

              <select
                value={fStatus}
                onChange={(e) => setFStatus(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="Submitted">Submitted</option>
                <option value="AI Classified">AI Classified</option>
                <option value="Assigned to Office">Assigned to Office</option>
                <option value="Under Investigation">Under Investigation</option>
                <option value="Technician Assigned">Technician Assigned</option>
                <option value="Resolved">Resolved</option>
                <option value="Reopened">Reopened</option>
              </select>

              <select
                value={fRisk}
                onChange={(e) => setFRisk(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">All Risk Tiers</option>
                <option value="Critical / Safety Priority">Critical / Safety Priority</option>
                <option value="High Risk">High Risk</option>
                <option value="Medium Risk">Medium Risk</option>
                <option value="Low Risk">Low Risk</option>
                <option value="OVERDUE">Already Overdue</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span>Registration Date:</span>
              <input
                type="date"
                value={fDateFrom}
                onChange={(e) => setFDateFrom(e.target.value)}
                className="px-2.5 py-1 border border-slate-300 rounded-lg"
              />
              <span>to</span>
              <input
                type="date"
                value={fDateTo}
                onChange={(e) => setFDateTo(e.target.value)}
                className="px-2.5 py-1 border border-slate-300 rounded-lg"
              />
              {(q ||
                fCategory !== 'ALL' ||
                fDivision !== 'ALL' ||
                fConsumerCat !== 'ALL' ||
                fPriority !== 'ALL' ||
                fStatus !== 'ALL' ||
                fRisk !== 'ALL' ||
                fDateFrom ||
                fDateTo ||
                fNeedsVerif) && (
                <button
                  onClick={() => {
                    setQ('');
                    setFCategory('ALL');
                    setFDivision('ALL');
                    setFConsumerCat('ALL');
                    setFPriority('ALL');
                    setFStatus('ALL');
                    setFRisk('ALL');
                    setFDateFrom('');
                    setFDateTo('');
                    setFNeedsVerif(false);
                  }}
                  className="text-blue-700 font-bold hover:underline cursor-pointer"
                >
                  Clear All Filters
                </button>
              )}
              <span className="ml-auto font-semibold text-slate-500">
                Showing {complaints.length} complaint(s)
              </span>
            </div>

            {/* 12-Column Operational Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-slate-200 text-slate-500 uppercase text-[11px]">
                    <th className="py-2.5 pr-3">Complaint ID</th>
                    <th className="py-2.5 pr-3">Consumer ID</th>
                    <th className="py-2.5 pr-3">Category</th>
                    <th className="py-2.5 pr-3">Consumer Type</th>
                    <th className="py-2.5 pr-3">Problem Location</th>
                    <th className="py-2.5 pr-3">Registered</th>
                    <th className="py-2.5 pr-3">Priority</th>
                    <th className="py-2.5 pr-3">Assigned Office</th>
                    <th className="py-2.5 pr-3">Est. Res.</th>
                    <th className="py-2.5 pr-3">Official SLA</th>
                    <th className="py-2.5 pr-3">Risk Status</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingTable ? (
                    <tr>
                      <td colSpan={12} className="py-10 text-center text-slate-400">
                        Loading complaint records...
                      </td>
                    </tr>
                  ) : complaints.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-10 text-center text-slate-400">
                        No complaints match the current filters.
                      </td>
                    </tr>
                  ) : (
                    complaints.map((c) => (
                      <tr
                        key={c.ticket_id}
                        onClick={() => setActiveTicketId(c.ticket_id)}
                        className={`cursor-pointer transition ${
                          c.is_safety_critical && c.current_status !== 'Resolved'
                            ? 'bg-red-50/70 hover:bg-red-100/70'
                            : c.is_overdue && c.current_status !== 'Resolved'
                            ? 'bg-orange-50/50 hover:bg-orange-100/50'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 pr-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                          {c.ticket_id}
                          {c.needs_manual_verification && !c.human_confirmed_category ? (
                            <span
                              className="ml-1 inline-block w-2 h-2 rounded-full bg-amber-500"
                              title="Needs Officer AI Verification"
                            />
                          ) : null}
                        </td>
                        <td className="py-3 pr-3 font-mono text-slate-600 whitespace-nowrap">
                          {c.consumer_account_id}
                        </td>
                        <td className="py-3 pr-3 font-semibold text-slate-800">
                          {c.final_category}
                        </td>
                        <td className="py-3 pr-3 text-slate-600">{c.consumer_category}</td>
                        <td className="py-3 pr-3 text-slate-700 max-w-[190px] truncate">
                          <span className="font-medium">{c.problem_division}:</span> {c.problem_address}
                        </td>
                        <td className="py-3 pr-3 text-slate-500 whitespace-nowrap">
                          {formatDateTime(c.registered_at)}
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                              c.priority === 'Critical / Safety'
                                ? 'bg-red-600 text-white'
                                : c.priority === 'High'
                                ? 'bg-orange-100 text-orange-900'
                                : c.priority === 'Medium'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {c.priority}
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-slate-700 max-w-[160px] truncate">
                          {c.assigned_office_name || 'Unassigned'}
                        </td>
                        <td className="py-3 pr-3 font-mono text-blue-800 whitespace-nowrap">
                          ~{c.predicted_resolution_hours}h
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <div className="font-mono font-bold text-slate-800">
                            {c.official_sla_hours}h
                          </div>
                          {c.current_status !== 'Resolved' && (
                            <div
                              className={`text-[10px] font-semibold ${
                                c.is_overdue ? 'text-red-700' : 'text-slate-500'
                              }`}
                            >
                              {c.is_overdue
                                ? `+${Math.abs(c.remaining_hours_to_deadline)}h late`
                                : `${c.remaining_hours_to_deadline}h left`}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                              c.live_risk_category === 'Critical / Safety Priority'
                                ? 'bg-red-100 text-red-900 border border-red-300'
                                : c.live_risk_category === 'High Risk'
                                ? 'bg-orange-100 text-orange-900'
                                : c.live_risk_category === 'Medium Risk'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-50 text-emerald-800'
                            }`}
                          >
                            {c.live_risk_category}
                          </span>
                        </td>
                        <td className="py-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold text-[10px] ${
                              c.current_status === 'Resolved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-800'
                            }`}
                          >
                            {c.current_status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 3: GEOGRAPHICAL GIS VISUALIZATION & OUTAGE CLUSTERS   */}
        {/* ========================================================= */}
        {tab === 'map' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap justify-between items-center gap-3">
              <div>
                <h1 className="text-lg font-extrabold text-slate-900">
                  Geographical Fault Visualization &amp; Recurring Outage Cluster Map
                </h1>
                <p className="text-xs text-slate-500">
                  Markers plot the <strong>Actual Electricity Problem Location</strong> (never the consumer's remote physical GPS).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={mapDivision}
                  onChange={(e) => {
                    setMapDivision(e.target.value);
                    setFocusCoords(null);
                  }}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
                >
                  <option value="ALL">All Divisions</option>
                  <option value="Bhubaneswar Central">Bhubaneswar Central</option>
                  <option value="Cuttack City">Cuttack City</option>
                  <option value="Khordha Rural">Khordha Rural</option>
                  <option value="Puri Coastal">Puri Coastal</option>
                </select>

                <select
                  value={mapCategory}
                  onChange={(e) => {
                    setMapCategory(e.target.value);
                    setFocusCoords(null);
                  }}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">All Categories</option>
                  {REGULATORY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <select
                  value={mapStatus}
                  onChange={(e) => {
                    setMapStatus(e.target.value);
                    setFocusCoords(null);
                  }}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="AI Classified">AI Classified</option>
                  <option value="Assigned to Office">Assigned to Office</option>
                  <option value="Under Investigation">Under Investigation</option>
                  <option value="Technician Assigned">Technician Assigned</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-4 text-xs bg-white px-4 py-2.5 rounded-xl border border-slate-200">
              <span className="font-bold text-slate-700 uppercase text-[11px]">Map Legend:</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-red-600 inline-block" />
                <strong>Red:</strong> Critical Safety Complaints
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-orange-600 inline-block" />
                <strong>Orange:</strong> High-Risk / Overdue Complaints
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" />
                <strong>Yellow:</strong> Pending / Active Complaints
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" />
                <strong>Green:</strong> Resolved Complaints
              </span>
            </div>

            <div className="grid lg:grid-cols-4 gap-5">
              <div className="lg:col-span-3">
                <ProviderGisMap
                  markers={mapMarkers}
                  clusters={mapClusters}
                  onSelectTicket={(tId) => setActiveTicketId(tId)}
                  focusCoords={focusCoords}
                />
              </div>

              {/* Recurring Geographical Problem Clusters Panel */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 h-fit">
                <div className="text-xs font-extrabold uppercase text-slate-800 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-orange-600" />
                  <span>Active Spatial Fault Clusters ({mapClusters.length})</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Areas with &ge;2 active complaints within a 1.8 km feeder radius.
                </p>

                {mapClusters.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-50 text-xs text-slate-500 text-center">
                    No active spatial outage clusters detected for current filter.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {mapClusters.map((cls) => (
                      <div
                        key={cls.cluster_id}
                        className={`p-3 rounded-xl border text-xs ${
                          cls.has_safety_hazard
                            ? 'bg-red-50 border-red-300'
                            : 'bg-orange-50/70 border-orange-300'
                        }`}
                      >
                        <div className="flex justify-between items-center font-bold text-slate-900">
                          <span>
                            {cls.cluster_id} · {cls.area}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-900 text-amber-300 text-[10px]">
                            {cls.complaint_count} faults
                          </span>
                        </div>
                        <div className="text-slate-700 font-medium mt-1">
                          Dominant: {cls.dominant_category}
                        </div>
                        <div className="flex flex-wrap gap-1 mt-2">
                          {cls.ticket_ids.map((tid) => (
                            <button
                              key={tid}
                              onClick={() => setActiveTicketId(tid)}
                              className="px-2 py-0.5 rounded bg-white border border-slate-300 font-mono text-[10px] font-bold hover:bg-slate-900 hover:text-white cursor-pointer"
                            >
                              {tid}
                            </button>
                          ))}
                        </div>
                        <button
                          onClick={() =>
                            setFocusCoords({ lat: cls.center_lat, lng: cls.center_lng })
                          }
                          className="mt-2 text-[11px] font-bold text-blue-800 hover:underline cursor-pointer"
                        >
                          Focus Map on Cluster Hotspot →
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 4: CONFIGURABLE OFFICIAL REGULATORY SLA RULES         */}
        {/* ========================================================= */}
        {tab === 'rules' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h1 className="text-lg font-extrabold text-slate-900">
                  Official Regulatory Response-Time Deadlines (Configurable SLA Rules)
                </h1>
                <p className="text-xs text-slate-500">
                  Defines the legally mandated response-time deadlines for each regulatory category (strictly separate from AI/baseline estimated durations).
                </p>
              </div>
              {employee?.role !== 'admin' && (
                <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                  Read-Only (Administrator role required to modify SLA deadlines)
                </span>
              )}
            </div>

            {ruleSaveMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>{ruleSaveMsg}</span>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-slate-200 text-slate-500 uppercase">
                    <th className="py-2.5 pr-3">Regulatory Category</th>
                    <th className="py-2.5 pr-3">Default Responsible Team</th>
                    <th className="py-2.5 pr-3">Urban SLA (Hours)</th>
                    <th className="py-2.5 pr-3">Rural SLA (Hours)</th>
                    <th className="py-2.5 pr-3">Regulatory Reference</th>
                    {employee?.role === 'admin' && <th className="py-2.5">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {Object.values(editingRules).map((r: any) => (
                    <tr key={r.id}>
                      <td className="py-3 pr-3 font-bold text-slate-900">
                        {r.category_name}
                      </td>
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
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                          />
                        ) : (
                          r.default_department
                        )}
                      </td>
                      <td className="py-3 pr-3 w-32">
                        {employee?.role === 'admin' ? (
                          <input
                            type="number"
                            step="0.5"
                            min="0.5"
                            value={r.sla_hours_urban}
                            onChange={(e) =>
                              setEditingRules({
                                ...editingRules,
                                [r.id]: { ...r, sla_hours_urban: e.target.value },
                              })
                            }
                            className="w-24 px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold"
                          />
                        ) : (
                          <span className="font-mono font-bold">{r.sla_hours_urban}h</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 w-32">
                        {employee?.role === 'admin' ? (
                          <input
                            type="number"
                            step="0.5"
                            min="0.5"
                            value={r.sla_hours_rural}
                            onChange={(e) =>
                              setEditingRules({
                                ...editingRules,
                                [r.id]: { ...r, sla_hours_rural: e.target.value },
                              })
                            }
                            className="w-24 px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold"
                          />
                        ) : (
                          <span className="font-mono font-bold">{r.sla_hours_rural}h</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-slate-600">
                        {employee?.role === 'admin' ? (
                          <input
                            type="text"
                            value={r.regulatory_reference}
                            onChange={(e) =>
                              setEditingRules({
                                ...editingRules,
                                [r.id]: { ...r, regulatory_reference: e.target.value },
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                          />
                        ) : (
                          r.regulatory_reference
                        )}
                      </td>
                      {employee?.role === 'admin' && (
                        <td className="py-3">
                          <button
                            onClick={() => handleSaveRule(r.id)}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 font-bold cursor-pointer"
                          >
                            Save Rule
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Complaint Command Workspace Modal */}
      {activeTicketId && (
        <ComplaintDetailModal
          ticketId={activeTicketId}
          employee={employee}
          metadata={metadata}
          onClose={() => setActiveTicketId(null)}
          onUpdated={refreshAll}
        />
      )}
    </div>
  );
};
