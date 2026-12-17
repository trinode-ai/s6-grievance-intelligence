import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  LayoutDashboard,
  BarChart3,
  ListFilter,
  Inbox,
  Clock,
  UserCheck,
  CheckCircle2,
  BrainCircuit,
  GitBranch,
  Timer,
  AlertTriangle,
  ShieldAlert,
  Map as MapIcon,
  MapPin,
  Layers,
  Users,
  Landmark,
  FileBarChart2,
  SlidersHorizontal,
  Settings,
  LogOut,
  Bell,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  Search,
  RefreshCw,
  ArrowUpDown,
  ArrowRight,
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
import { CountUp } from './CountUp';
import { ComplaintDetailModal } from './ComplaintDetailModal';
import { GisCluster, GisMarker, ProviderGisMap } from './ProviderGisMap';
import { ProviderIntelligenceViews } from './ProviderIntelligenceViews';

interface ProviderPortalProps {
  employee: any;
  onLogout: () => void;
  onBackToGateway: () => void;
}

type ProviderSection =
  | 'dashboard'
  | 'analytics'
  | 'ops-all'
  | 'ops-new'
  | 'ops-pending'
  | 'ops-assigned'
  | 'ops-resolved'
  | 'ai-classification'
  | 'ai-routing'
  | 'ai-resolution'
  | 'ai-risk'
  | 'ai-safety'
  | 'geo-map'
  | 'geo-area'
  | 'geo-clusters'
  | 'admin-employees'
  | 'admin-offices'
  | 'admin-reports'
  | 'admin-rules'
  | 'admin-settings';

const PAGE_SIZE = 8;

export const ProviderPortal: React.FC<ProviderPortalProps> = ({
  employee,
  onLogout,
  onBackToGateway,
}) => {
  const [section, setSection] = useState<ProviderSection>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    Overview: true,
    'Complaint Operations': true,
    'AI Intelligence': true,
    'Geographical Intelligence': false,
    Administration: false,
  });

  const [metadata, setMetadata] = useState<any>(null);
  const [dashData, setDashData] = useState<any>(null);
  const [healthInfo, setHealthInfo] = useState<any>(null);
  const [trendRange, setTrendRange] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [dashDivision, setDashDivision] = useState<string>('ALL');

  // Complaints table state (search, filters, sorting, pagination)
  const [complaints, setComplaints] = useState<any[]>([]);
  const [loadingTable, setLoadingTable] = useState(false);
  const [q, setQ] = useState('');
  const [fCategory, setFCategory] = useState('ALL');
  const [fDivision, setFDivision] = useState('ALL');
  const [fPriority, setFPriority] = useState('ALL');
  const [fRisk, setFRisk] = useState('ALL');
  const [sortField, setSortField] = useState<'registered_at' | 'official_sla_hours' | 'priority'>(
    'registered_at'
  );
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  // GIS state
  const [mapMarkers, setMapMarkers] = useState<GisMarker[]>([]);
  const [mapClusters, setMapClusters] = useState<GisCluster[]>([]);
  const [mapCategory, setMapCategory] = useState('ALL');
  const [mapStatus, setMapStatus] = useState('ALL');
  const [mapDivision, setMapDivision] = useState('ALL');
  const [focusCoords, setFocusCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Active Ticket Modal & Admin SLA rules
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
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
      const rows = await apiFetch('/api/provider/complaints', {}, 'provider');
      setComplaints(rows);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingTable(false);
    }
  }, []);

  const loadMapData = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (mapCategory !== 'ALL') params.set('category', mapCategory);
      if (mapStatus !== 'ALL') params.set('status', mapStatus);
      if (mapDivision !== 'ALL') params.set('division', mapDivision);
      const res = await apiFetch(`/api/provider/map?${params.toString()}`, {}, 'provider');
      setMapMarkers(res.markers || []);
      setMapClusters(res.clusters || []);
    } catch (err) {
      console.error(err);
    }
  }, [mapCategory, mapStatus, mapDivision]);

  useEffect(() => {
    loadMetadata();
    loadComplaints();
    apiFetch('/api/health').then(setHealthInfo).catch(() => null);
  }, [loadMetadata, loadComplaints]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (section === 'geo-map' || section === 'geo-clusters') loadMapData();
  }, [section, loadMapData]);

  const refreshAll = () => {
    loadMetadata();
    loadDashboard();
    loadComplaints();
    if (section === 'geo-map' || section === 'geo-clusters') loadMapData();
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

  // Filtered + Sorted + Paginated complaints for Complaint Operations pages
  const filteredOpsComplaints = useMemo(() => {
    let list = [...complaints];
    if (section === 'ops-new') {
      list = list.filter((c) => ['Submitted', 'AI Classified'].includes(c.current_status));
    } else if (section === 'ops-pending') {
      list = list.filter((c) =>
        ['Submitted', 'AI Classified', 'Assigned to Office', 'Under Investigation'].includes(
          c.current_status
        )
      );
    } else if (section === 'ops-assigned') {
      list = list.filter((c) => c.current_status === 'Technician Assigned' || c.assigned_technician_id);
    } else if (section === 'ops-resolved') {
      list = list.filter((c) => c.current_status === 'Resolved');
    }

    if (q.trim()) {
      const s = q.toLowerCase();
      list = list.filter(
        (c) =>
          c.ticket_id?.toLowerCase().includes(s) ||
          c.consumer_account_id?.toLowerCase().includes(s) ||
          c.problem_address?.toLowerCase().includes(s) ||
          c.final_category?.toLowerCase().includes(s)
      );
    }
    if (fCategory !== 'ALL') list = list.filter((c) => c.final_category === fCategory);
    if (fDivision !== 'ALL') list = list.filter((c) => c.problem_division === fDivision);
    if (fPriority !== 'ALL') list = list.filter((c) => c.priority === fPriority);
    if (fRisk !== 'ALL') {
      list =
        fRisk === 'OVERDUE'
          ? list.filter((c) => c.is_overdue)
          : list.filter((c) => c.live_risk_category === fRisk);
    }

    const prioWeight: Record<string, number> = {
      'Critical / Safety': 4,
      High: 3,
      Medium: 2,
      Low: 1,
    };

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'official_sla_hours') {
        cmp = Number(a.official_sla_hours) - Number(b.official_sla_hours);
      } else if (sortField === 'priority') {
        cmp = (prioWeight[a.priority] || 0) - (prioWeight[b.priority] || 0);
      } else {
        cmp = String(a.registered_at).localeCompare(String(b.registered_at));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [complaints, section, q, fCategory, fDivision, fPriority, fRisk, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredOpsComplaints.length / PAGE_SIZE));
  const pagedComplaints = filteredOpsComplaints.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  const toggleSort = (field: 'registered_at' | 'official_sla_hours' | 'priority') => {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const sidebarGroups = [
    {
      name: 'Overview',
      items: [
        { id: 'dashboard' as ProviderSection, label: 'Dashboard', icon: LayoutDashboard },
        { id: 'analytics' as ProviderSection, label: 'Analytics', icon: BarChart3 },
      ],
    },
    {
      name: 'Complaint Operations',
      items: [
        { id: 'ops-all' as ProviderSection, label: 'All Complaints', icon: ListFilter },
        { id: 'ops-new' as ProviderSection, label: 'New Complaints', icon: Inbox },
        { id: 'ops-pending' as ProviderSection, label: 'Pending Complaints', icon: Clock },
        { id: 'ops-assigned' as ProviderSection, label: 'Assigned Complaints', icon: UserCheck },
        { id: 'ops-resolved' as ProviderSection, label: 'Resolved Complaints', icon: CheckCircle2 },
      ],
    },
    {
      name: 'AI Intelligence',
      items: [
        { id: 'ai-classification' as ProviderSection, label: 'AI Classification', icon: BrainCircuit },
        { id: 'ai-routing' as ProviderSection, label: 'Intelligent Routing', icon: GitBranch },
        { id: 'ai-resolution' as ProviderSection, label: 'Resolution Prediction', icon: Timer },
        { id: 'ai-risk' as ProviderSection, label: 'Deadline Risk Analysis', icon: AlertTriangle },
        {
          id: 'ai-safety' as ProviderSection,
          label: 'Safety-Critical Alerts',
          icon: ShieldAlert,
          badge: dashData?.stats?.safety_critical_complaints || 0,
        },
      ],
    },
    {
      name: 'Geographical Intelligence',
      items: [
        { id: 'geo-map' as ProviderSection, label: 'Complaint Map', icon: MapIcon },
        { id: 'geo-area' as ProviderSection, label: 'Area-wise Analysis', icon: MapPin },
        { id: 'geo-clusters' as ProviderSection, label: 'Complaint Clustering', icon: Layers },
      ],
    },
    {
      name: 'Administration',
      items: [
        { id: 'admin-employees' as ProviderSection, label: 'Employee Management', icon: Users },
        { id: 'admin-offices' as ProviderSection, label: 'Office / Divisions', icon: Landmark },
        { id: 'admin-reports' as ProviderSection, label: 'Reports', icon: FileBarChart2 },
        { id: 'admin-rules' as ProviderSection, label: 'Response-Time Rules', icon: SlidersHorizontal },
        { id: 'admin-settings' as ProviderSection, label: 'System Settings', icon: Settings },
      ],
    },
  ];

  const stats = dashData?.stats || {};
  const perf = dashData?.performance || {};
  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const renderStatusPill = (c: any) => {
    if (c.is_safety_critical && c.current_status !== 'Resolved') {
      return (
        <span className="px-2.5 py-0.5 rounded-full bg-[#783D4B] text-[#F8F5ED] text-[10px] font-bold">
          Critical / Safety
        </span>
      );
    }
    if (c.current_status === 'Resolved') {
      return (
        <span className="px-2.5 py-0.5 rounded-full bg-[#DCE8DA] text-[#174C3C] text-[10px] font-bold">
          Resolved
        </span>
      );
    }
    if (c.live_risk_category === 'High Risk' || c.is_overdue) {
      return (
        <span className="px-2.5 py-0.5 rounded-full bg-[#C96F50]/20 text-[#C96F50] text-[10px] font-bold">
          High Risk · {c.current_status}
        </span>
      );
    }
    if (c.current_status === 'Under Investigation') {
      return (
        <span className="px-2.5 py-0.5 rounded-full bg-[#242824]/10 text-[#242824] text-[10px] font-bold">
          Under Review
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 rounded-full bg-[#D6AD60]/30 text-[#242824] text-[10px] font-bold">
        Pending · {c.current_status}
      </span>
    );
  };

  const renderSidebar = () => (
    <div className="flex flex-col h-full bg-[#242824] text-[#F8F5ED]">
      <div className="px-4 h-16 flex items-center justify-between border-b border-white/10">
        <button
          onClick={onBackToGateway}
          className="flex items-center gap-2.5 text-left cursor-pointer overflow-hidden"
        >
          <div className="w-8 h-8 rounded-xl bg-[#174C3C] border border-[#D6AD60]/40 text-[#D6AD60] flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          {!sidebarCollapsed && (
            <div className="truncate">
              <span className="font-serif-editorial font-bold text-base block leading-tight text-[#F8F5ED]">
                Vidyut Ops
              </span>
              <span className="text-[10px] text-[#D6AD60] uppercase tracking-wider font-semibold">
                Provider Command
              </span>
            </div>
          )}
        </button>
        <button
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          className="hidden lg:flex p-1.5 rounded-lg text-[#DCE8DA]/70 hover:bg-white/10 cursor-pointer"
        >
          {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-2.5">
        {sidebarGroups.map((grp) => {
          const isOpen = sidebarCollapsed || openGroups[grp.name];
          return (
            <div key={grp.name} className="space-y-0.5">
              {!sidebarCollapsed && (
                <button
                  onClick={() =>
                    setOpenGroups((prev) => ({ ...prev, [grp.name]: !prev[grp.name] }))
                  }
                  className="w-full px-2.5 py-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-[#DCE8DA]/55 hover:text-[#D6AD60] cursor-pointer"
                >
                  <span>{grp.name}</span>
                  <ChevronDown
                    className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>
              )}
              {isOpen &&
                grp.items.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setSection(item.id);
                        setPage(1);
                        setMobileMenuOpen(false);
                      }}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-[#174C3C] text-[#F8F5ED] shadow-xs border border-[#239B75]/40'
                          : 'text-[#DCE8DA]/80 hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#D6AD60]' : ''}`} />
                      {!sidebarCollapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
                      {!sidebarCollapsed && item.badge ? (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#783D4B] text-[#F8F5ED] text-[10px] font-bold">
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
            </div>
          );
        })}
      </div>

      <div className="p-3 border-t border-white/10">
        <button
          onClick={() => {
            setProviderToken(null);
            onLogout();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#DCE8DA]/75 hover:bg-[#783D4B] hover:text-white transition cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!sidebarCollapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  const isOpsSection = section.startsWith('ops-');
  const isIntelligenceOrAdmin =
    section.startsWith('ai-') || section.startsWith('admin-') || section === 'geo-area';

  return (
    <div className="min-h-screen bg-[#F8F5ED] text-[#242824] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-300 sticky top-0 h-screen ${
          sidebarCollapsed ? 'w-18' : 'w-64'
        }`}
      >
        {renderSidebar()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full shadow-2xl">{renderSidebar()}</div>
          <div
            className="flex-1 bg-[#242824]/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Operations Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Top Header */}
        <header className="h-16 bg-[#F8F5ED]/95 backdrop-blur-sm border-b border-[#EFE9DC] px-4 sm:px-8 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-[#EFE9DC] text-[#174C3C] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <div className="text-xs font-semibold text-[#242824]/60">{todayLabel}</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setSection('ai-safety')}
              className="relative p-2 rounded-xl bg-[#EFE9DC] hover:bg-[#DCE8DA] text-[#174C3C] cursor-pointer"
              title="Safety & Risk Alerts"
            >
              <Bell className="w-4 h-4" />
              {(stats.safety_critical_complaints || 0) > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#783D4B] text-[#F8F5ED] text-[10px] font-bold flex items-center justify-center">
                  {stats.safety_critical_complaints}
                </span>
              )}
            </button>
            <button
              onClick={refreshAll}
              className="p-2 rounded-xl bg-[#EFE9DC] hover:bg-[#DCE8DA] text-[#174C3C] cursor-pointer"
              title="Refresh Data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <div className="hidden sm:flex items-center gap-2.5 pl-3 border-l border-[#EFE9DC]">
              <div className="text-right leading-tight">
                <div className="text-xs font-bold text-[#174C3C]">{employee?.name}</div>
                <div className="text-[10px] text-[#242824]/60 uppercase font-semibold">
                  {employee?.role} · {employee?.division}
                </div>
              </div>
              <div className="w-8 h-8 rounded-full bg-[#174C3C] text-[#D6AD60] font-bold text-xs flex items-center justify-center">
                {(employee?.name || 'E').slice(0, 2).toUpperCase()}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-7">
          {/* ========================================================= */}
          {/* 1. FOCUSED PROVIDER DASHBOARD HOMEPAGE                    */}
          {/* ========================================================= */}
          {section === 'dashboard' && (
            <div className="space-y-6 animate-fade-up">
              <div className="flex flex-wrap justify-between items-end gap-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#239B75]">
                    Operations Command
                  </span>
                  <h1 className="heading-editorial text-3xl sm:text-4xl text-[#174C3C] mt-0.5">
                    Welcome, {employee?.name}
                  </h1>
                </div>
                <select
                  value={dashDivision}
                  onChange={(e) => setDashDivision(e.target.value)}
                  className="px-3.5 py-2 text-xs font-semibold bg-white border border-[#EFE9DC] rounded-xl text-[#174C3C]"
                >
                  <option value="ALL">All Service Divisions</option>
                  <option value="Bhubaneswar Central">Bhubaneswar Central</option>
                  <option value="Cuttack City">Cuttack City</option>
                  <option value="Khordha Rural">Khordha Rural</option>
                  <option value="Puri Coastal">Puri Coastal</option>
                </select>
              </div>

              {/* Compact 4-Card Operational Summary */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-[#EFE9DC] p-5">
                  <div className="text-[11px] font-bold uppercase text-[#242824]/55">Total Complaints</div>
                  <div className="text-3xl font-extrabold text-[#174C3C] mt-1">
                    <CountUp value={stats.total_complaints ?? 0} />
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#D6AD60]/50 p-5">
                  <div className="text-[11px] font-bold uppercase text-[#C96F50]">New Complaints</div>
                  <div className="text-3xl font-extrabold text-[#C96F50] mt-1">
                    <CountUp value={stats.new_complaints ?? 0} />
                  </div>
                </div>
                <div className="bg-[#EFE9DC]/70 rounded-2xl border border-[#D6AD60]/50 p-5">
                  <div className="text-[11px] font-bold uppercase text-[#242824]/70">Pending Action</div>
                  <div className="text-3xl font-extrabold text-[#242824] mt-1">
                    <CountUp value={stats.pending_complaints ?? 0} />
                  </div>
                </div>
                <div className="bg-[#DCE8DA]/70 rounded-2xl border border-[#239B75]/30 p-5">
                  <div className="text-[11px] font-bold uppercase text-[#174C3C]">Resolved</div>
                  <div className="text-3xl font-extrabold text-[#239B75] mt-1">
                    <CountUp value={stats.resolved_complaints ?? 0} />
                  </div>
                </div>
              </div>

              {/* Critical Safety & At-Risk Highlights */}
              <div className="grid lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-3xl border border-[#783D4B]/30 p-5 space-y-3">
                  <div className="flex justify-between items-center">
                    <h2 className="heading-editorial text-xl text-[#783D4B] flex items-center gap-2">
                      <ShieldAlert className="w-5 h-5" /> Critical Safety Alerts
                    </h2>
                    <button
                      onClick={() => setSection('ai-safety')}
                      className="text-xs font-bold text-[#783D4B] hover:underline cursor-pointer"
                    >
                      Open Monitor →
                    </button>
                  </div>
                  {(dashData?.alerts || []).filter((a: any) => a.type === 'safety').length === 0 ? (
                    <p className="text-xs text-[#242824]/60 py-4">No active safety alerts.</p>
                  ) : (
                    (dashData?.alerts || [])
                      .filter((a: any) => a.type === 'safety')
                      .slice(0, 3)
                      .map((al: any, i: number) => (
                        <div
                          key={i}
                          onClick={() => setActiveTicketId(al.ticket_id)}
                          className="p-3.5 rounded-2xl bg-[#783D4B] text-[#F8F5ED] text-xs cursor-pointer hover:opacity-95 transition"
                        >
                          <div className="font-bold text-[#D6AD60]">{al.title}</div>
                          <div className="mt-0.5 text-[#F8F5ED]/90">{al.detail}</div>
                        </div>
                      ))
                  )}
                </div>

                <div className="bg-white rounded-3xl border border-[#C96F50]/30 p-5 space-y-3">
                  <div className="flex justify-between items-center">
                    <h2 className="heading-editorial text-xl text-[#C96F50] flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5" /> At Risk of Missing Deadlines
                    </h2>
                    <button
                      onClick={() => setSection('ai-risk')}
                      className="text-xs font-bold text-[#C96F50] hover:underline cursor-pointer"
                    >
                      Risk Analysis →
                    </button>
                  </div>
                  {(dashData?.alerts || []).filter((a: any) => a.type !== 'safety').length === 0 ? (
                    <p className="text-xs text-[#242824]/60 py-4">No imminent deadline risks.</p>
                  ) : (
                    (dashData?.alerts || [])
                      .filter((a: any) => a.type !== 'safety')
                      .slice(0, 3)
                      .map((al: any, i: number) => (
                        <div
                          key={i}
                          onClick={() => setActiveTicketId(al.ticket_id)}
                          className="p-3.5 rounded-2xl bg-[#EFE9DC] border border-[#C96F50]/40 text-xs cursor-pointer hover:bg-[#DCE8DA]/40 transition"
                        >
                          <div className="font-bold text-[#783D4B]">{al.title}</div>
                          <div className="mt-0.5 text-[#242824]/80">{al.detail}</div>
                        </div>
                      ))
                  )}
                </div>
              </div>

              {/* Recent Incoming Complaints + Resolution Overview */}
              <div className="grid lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white rounded-3xl border border-[#EFE9DC] p-5">
                  <div className="flex justify-between items-center mb-4">
                    <h2 className="heading-editorial text-xl text-[#174C3C]">
                      Recent Incoming Complaints
                    </h2>
                    <button
                      onClick={() => setSection('ops-all')}
                      className="text-xs font-bold text-[#174C3C] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      Manage All <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="divide-y divide-[#EFE9DC]">
                    {complaints.slice(0, 5).map((c) => (
                      <div
                        key={c.ticket_id}
                        onClick={() => setActiveTicketId(c.ticket_id)}
                        className="py-3 flex flex-wrap justify-between items-center gap-3 hover:bg-[#F8F5ED] px-2 -mx-2 rounded-xl cursor-pointer"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#174C3C]">
                              {c.ticket_id}
                            </span>
                            <span className="text-xs font-semibold">{c.final_category}</span>
                          </div>
                          <div className="text-[11px] text-[#242824]/60 truncate max-w-md">
                            {c.problem_division} · {c.problem_address}
                          </div>
                        </div>
                        {renderStatusPill(c)}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-3xl border border-[#EFE9DC] p-5 flex flex-col justify-between space-y-4">
                  <div>
                    <h2 className="heading-editorial text-xl text-[#174C3C] mb-3">
                      Resolution Overview
                    </h2>
                    <div className="space-y-3 text-xs">
                      <div className="p-3.5 rounded-2xl bg-[#F8F5ED]">
                        <div className="text-[#242824]/60 font-semibold">Avg. Resolution Time</div>
                        <div className="text-2xl font-extrabold text-[#174C3C] mt-0.5">
                          {perf.avg_resolution_hours ?? 'N/A'} hrs
                        </div>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-[#DCE8DA]/60">
                        <div className="text-[#174C3C] font-semibold">Within Official SLA</div>
                        <div className="text-2xl font-extrabold text-[#239B75] mt-0.5">
                          {perf.sla_compliance_pct ?? 'N/A'}%
                        </div>
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => setSection('analytics')}
                    className="w-full py-2.5 rounded-xl bg-[#EFE9DC] hover:bg-[#DCE8DA] text-[#174C3C] text-xs font-bold cursor-pointer"
                  >
                    Open Detailed Analytics →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* 2. DEDICATED ANALYTICS PAGE                               */}
          {/* ========================================================= */}
          {section === 'analytics' && (
            <div className="space-y-6 animate-fade-up">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#239B75]">
                    Overview · Analytics
                  </span>
                  <h1 className="heading-editorial text-3xl text-[#174C3C] mt-0.5">
                    Trends &amp; Resolution Performance
                  </h1>
                </div>
                <div className="inline-flex rounded-xl bg-white border border-[#EFE9DC] p-1 text-xs">
                  {(['daily', 'weekly', 'monthly'] as const).map((tr) => (
                    <button
                      key={tr}
                      onClick={() => setTrendRange(tr)}
                      className={`px-3 py-1 rounded-lg font-bold capitalize cursor-pointer ${
                        trendRange === tr ? 'bg-[#174C3C] text-[#F8F5ED]' : 'text-[#242824]/70'
                      }`}
                    >
                      {tr}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6">
                <h2 className="text-xs font-bold uppercase text-[#242824]/60 mb-4">
                  Complaints Received vs. Resolved ({trendRange})
                </h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dashData?.charts?.trends?.[trendRange] || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFE9DC" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Area type="monotone" dataKey="received" name="Received" stroke="#C96F50" fill="#C96F50" fillOpacity={0.22} />
                      <Area type="monotone" dataKey="resolved" name="Resolved" stroke="#174C3C" fill="#239B75" fillOpacity={0.28} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6">
                  <h2 className="text-xs font-bold uppercase text-[#242824]/60 mb-4">
                    Complaints by Regulatory Category
                  </h2>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        layout="vertical"
                        data={dashData?.charts?.by_category || []}
                        margin={{ left: 24, right: 16 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFE9DC" />
                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                        <YAxis type="category" dataKey="category" width={160} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="count" name="Complaints" fill="#174C3C" radius={[0, 6, 6, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6">
                  <h2 className="text-xs font-bold uppercase text-[#242824]/60 mb-4">
                    Complaints by Division
                  </h2>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dashData?.charts?.by_division || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFE9DC" />
                        <XAxis dataKey="division" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="count" name="Complaints" fill="#C96F50" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* 3. COMPLAINT MANAGEMENT TABLE (SORT + FILTER + PAGINATION)*/}
          {/* ========================================================= */}
          {isOpsSection && (
            <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6 space-y-5 animate-fade-up">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#239B75]">
                    Complaint Operations
                  </span>
                  <h1 className="heading-editorial text-3xl text-[#174C3C] mt-0.5">
                    {section === 'ops-new'
                      ? 'New Incoming Complaints'
                      : section === 'ops-pending'
                      ? 'Pending Complaints'
                      : section === 'ops-assigned'
                      ? 'Assigned Complaints'
                      : section === 'ops-resolved'
                      ? 'Resolved Complaints'
                      : 'All Complaints Directory'}
                  </h1>
                </div>
                <span className="text-xs font-semibold text-[#242824]/60">
                  {filteredOpsComplaints.length} record(s)
                </span>
              </div>

              {/* Search & Filter Controls */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <div className="col-span-2 relative">
                  <Search className="w-3.5 h-3.5 text-[#242824]/45 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search Ticket, Consumer ID, address..."
                    className="w-full pl-8 pr-3 py-2 bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                  />
                </div>
                <select
                  value={fCategory}
                  onChange={(e) => {
                    setFCategory(e.target.value);
                    setPage(1);
                  }}
                  className="px-2.5 py-2 bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                >
                  <option value="ALL">All Categories</option>
                  {REGULATORY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select
                  value={fDivision}
                  onChange={(e) => {
                    setFDivision(e.target.value);
                    setPage(1);
                  }}
                  className="px-2.5 py-2 bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                >
                  <option value="ALL">All Divisions</option>
                  <option value="Bhubaneswar Central">Bhubaneswar Central</option>
                  <option value="Cuttack City">Cuttack City</option>
                  <option value="Khordha Rural">Khordha Rural</option>
                  <option value="Puri Coastal">Puri Coastal</option>
                </select>
                <select
                  value={fPriority}
                  onChange={(e) => {
                    setFPriority(e.target.value);
                    setPage(1);
                  }}
                  className="px-2.5 py-2 bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                >
                  <option value="ALL">All Priorities</option>
                  <option value="Critical / Safety">Critical / Safety</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
                <select
                  value={fRisk}
                  onChange={(e) => {
                    setFRisk(e.target.value);
                    setPage(1);
                  }}
                  className="px-2.5 py-2 bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                >
                  <option value="ALL">All Deadline Risks</option>
                  <option value="Critical / Safety Priority">Critical / Safety</option>
                  <option value="High Risk">High Risk</option>
                  <option value="Medium Risk">Medium Risk</option>
                  <option value="Low Risk">Low Risk</option>
                  <option value="OVERDUE">Overdue</option>
                </select>
              </div>

              {/* Clean Data Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b-2 border-[#EFE9DC] text-[#242824]/55 uppercase text-[11px]">
                      <th className="py-3 pr-3">Complaint ID</th>
                      <th className="py-3 pr-3">Category</th>
                      <th className="py-3 pr-3">Problem Location</th>
                      <th className="py-3 pr-3">
                        <button
                          onClick={() => toggleSort('registered_at')}
                          className="inline-flex items-center gap-1 font-bold uppercase cursor-pointer"
                        >
                          Registered <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 pr-3">
                        <button
                          onClick={() => toggleSort('priority')}
                          className="inline-flex items-center gap-1 font-bold uppercase cursor-pointer"
                        >
                          Priority <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 pr-3">Assigned Office</th>
                      <th className="py-3 pr-3">
                        <button
                          onClick={() => toggleSort('official_sla_hours')}
                          className="inline-flex items-center gap-1 font-bold uppercase cursor-pointer"
                        >
                          Est / SLA <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE9DC]">
                    {loadingTable ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-[#242824]/50">
                          Loading complaints...
                        </td>
                      </tr>
                    ) : pagedComplaints.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-[#242824]/50">
                          No complaints match these filters.
                        </td>
                      </tr>
                    ) : (
                      pagedComplaints.map((c) => (
                        <tr
                          key={c.ticket_id}
                          onClick={() => setActiveTicketId(c.ticket_id)}
                          className="hover:bg-[#F8F5ED] cursor-pointer transition"
                        >
                          <td className="py-3 pr-3 font-mono font-bold text-[#174C3C] whitespace-nowrap">
                            {c.ticket_id}
                          </td>
                          <td className="py-3 pr-3 font-semibold">{c.final_category}</td>
                          <td className="py-3 pr-3 text-[#242824]/75 max-w-[200px] truncate">
                            {c.problem_division} · {c.problem_address}
                          </td>
                          <td className="py-3 pr-3 text-[#242824]/60 whitespace-nowrap">
                            {formatDateTime(c.registered_at)}
                          </td>
                          <td className="py-3 pr-3 font-semibold whitespace-nowrap">{c.priority}</td>
                          <td className="py-3 pr-3 text-[#242824]/75 max-w-[160px] truncate">
                            {c.assigned_office_name || 'Unassigned'}
                          </td>
                          <td className="py-3 pr-3 font-mono whitespace-nowrap">
                            ~{c.predicted_resolution_hours}h / <strong>{c.official_sla_hours}h</strong>
                          </td>
                          <td className="py-3 whitespace-nowrap">{renderStatusPill(c)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex justify-between items-center pt-2 text-xs text-[#242824]/65">
                <span>
                  Page {page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-lg bg-[#EFE9DC] disabled:opacity-40 font-semibold cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1.5 rounded-lg bg-[#174C3C] text-[#F8F5ED] disabled:opacity-40 font-semibold cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* 4. GEOGRAPHICAL MAP & CLUSTERING PAGES                    */}
          {/* ========================================================= */}
          {(section === 'geo-map' || section === 'geo-clusters') && (
            <div className="space-y-5 animate-fade-up">
              <div className="bg-white rounded-3xl border border-[#EFE9DC] p-5 flex flex-wrap justify-between items-center gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#239B75]">
                    Geographical Intelligence
                  </span>
                  <h1 className="heading-editorial text-3xl text-[#174C3C] mt-0.5">
                    {section === 'geo-clusters'
                      ? 'Spatial Fault Clustering & Outage Hotspots'
                      : 'Interactive Complaint Fault Map'}
                  </h1>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <select
                    value={mapDivision}
                    onChange={(e) => setMapDivision(e.target.value)}
                    className="px-3 py-1.5 bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl font-semibold"
                  >
                    <option value="ALL">All Divisions</option>
                    <option value="Bhubaneswar Central">Bhubaneswar Central</option>
                    <option value="Cuttack City">Cuttack City</option>
                    <option value="Khordha Rural">Khordha Rural</option>
                    <option value="Puri Coastal">Puri Coastal</option>
                  </select>
                  <select
                    value={mapCategory}
                    onChange={(e) => setMapCategory(e.target.value)}
                    className="px-3 py-1.5 bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                  >
                    <option value="ALL">All Categories</option>
                    {REGULATORY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <select
                    value={mapStatus}
                    onChange={(e) => setMapStatus(e.target.value)}
                    className="px-3 py-1.5 bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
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

              <div className="grid lg:grid-cols-4 gap-5">
                <div className="lg:col-span-3">
                  <ProviderGisMap
                    markers={mapMarkers}
                    clusters={mapClusters}
                    onSelectTicket={(tid) => setActiveTicketId(tid)}
                    focusCoords={focusCoords}
                  />
                </div>
                <div className="bg-white rounded-3xl border border-[#EFE9DC] p-4 space-y-3 h-fit">
                  <div className="text-xs font-extrabold uppercase text-[#174C3C]">
                    Detected Clusters ({mapClusters.length})
                  </div>
                  {mapClusters.length === 0 ? (
                    <p className="text-xs text-[#242824]/60">No spatial clusters detected.</p>
                  ) : (
                    mapClusters.map((cls) => (
                      <div
                        key={cls.cluster_id}
                        className="p-3 rounded-2xl bg-[#F8F5ED] border border-[#C96F50]/40 text-xs space-y-1.5"
                      >
                        <div className="flex justify-between font-bold text-[#174C3C]">
                          <span>{cls.area}</span>
                          <span className="text-[#C96F50]">{cls.complaint_count} faults</span>
                        </div>
                        <div className="text-[#242824]/75">{cls.dominant_category}</div>
                        <button
                          onClick={() =>
                            setFocusCoords({ lat: cls.center_lat, lng: cls.center_lng })
                          }
                          className="text-[11px] font-bold text-[#174C3C] hover:underline cursor-pointer"
                        >
                          Focus Hotspot on Map →
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* 5. DEDICATED AI INTELLIGENCE & ADMINISTRATION PAGES       */}
          {/* ========================================================= */}
          {isIntelligenceOrAdmin && (
            <ProviderIntelligenceViews
              section={section}
              complaints={complaints}
              metadata={metadata}
              dashData={dashData}
              healthInfo={healthInfo}
              employee={employee}
              editingRules={editingRules}
              setEditingRules={setEditingRules}
              ruleSaveMsg={ruleSaveMsg}
              onSaveRule={handleSaveRule}
              onOpenTicket={(tid) => setActiveTicketId(tid)}
            />
          )}
        </main>
      </div>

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
