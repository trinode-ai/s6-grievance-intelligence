import React, { useCallback, useEffect, useState } from 'react';
import {
  Zap,
  LayoutDashboard,
  FilePlus2,
  ClipboardList,
  SearchCheck,
  History,
  Bell,
  HelpCircle,
  BookOpen,
  User,
  IdCard,
  Settings,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  MapPin,
  Navigation,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Sparkles,
  Upload,
  FileText,
  Building2,
  ArrowRight,
  ArrowLeft,
  PhoneCall,
  ChevronDown,
} from 'lucide-react';
import {
  apiFetch,
  formatDateTime,
  getConsumerToken,
  REGULATORY_CATEGORIES,
  setConsumerToken,
} from '../api';
import { CountUp } from './CountUp';
import { LocationPickerMap } from './LocationPickerMap';

interface ConsumerPortalProps {
  consumer: any;
  initialSection?: ConsumerSection;
  onLogout: () => void;
  onBackToGateway: () => void;
}

export type ConsumerSection =
  | 'dashboard'
  | 'register'
  | 'my-complaints'
  | 'track'
  | 'history'
  | 'notifications'
  | 'help'
  | 'faq'
  | 'profile'
  | 'consumer-details'
  | 'settings';

const QUICK_LANDMARKS = [
  { label: 'Saheed Nagar, Bhubaneswar', lat: 20.2906, lng: 85.8453, div: 'Bhubaneswar Central', area: 'Saheed Nagar', rural: 'Urban' },
  { label: 'Patia / Infocity, Bhubaneswar', lat: 20.3489, lng: 85.8165, div: 'Bhubaneswar Central', area: 'Patia', rural: 'Urban' },
  { label: 'Badambadi / Link Road, Cuttack', lat: 20.4625, lng: 85.883, div: 'Cuttack City', area: 'Badambadi', rural: 'Urban' },
  { label: 'Begunia Feeder, Khordha Rural', lat: 20.1985, lng: 85.542, div: 'Khordha Rural', area: 'Begunia', rural: 'Rural' },
  { label: 'Grand Road, Puri Coastal', lat: 19.8065, lng: 85.8265, div: 'Puri Coastal', area: 'Grand Road', rural: 'Urban' },
];

const FAQ_ITEMS = [
  {
    q: 'Can I report an electricity problem at a location different from where I am standing?',
    a: 'Yes. In Step 2 of Register New Complaint, select "Yes — Report a problem at a different location". You can search for the locality, enter the address manually, or drop the Red Fault Pin directly on the map.',
  },
  {
    q: 'What if I deny browser location permission?',
    a: 'Complaint registration is never blocked. You can type the problem address manually, select your Service Division, or click on the interactive map to place the pin.',
  },
  {
    q: 'How are fallen live wires or sparking electrical hazards handled?',
    a: 'Any life-safety electrical hazard is automatically escalated to Critical Safety Priority for immediate department officer review and emergency crew dispatch. Always stay clear and also call 1912 if urgent.',
  },
  {
    q: 'What is the difference between Estimated Resolution Time and Official Deadline?',
    a: 'The Official Regulatory Deadline is the maximum response time mandated by electricity regulatory standards for that category, whereas the Estimated Resolution Time reflects expected completion based on current office workload and conditions.',
  },
];

export const ConsumerPortal: React.FC<ConsumerPortalProps> = ({
  consumer,
  initialSection = 'dashboard',
  onLogout,
  onBackToGateway,
}) => {
  const [section, setSection] = useState<ConsumerSection>(initialSection);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dashData, setDashData] = useState<any>(null);
  const [loadingDash, setLoadingDash] = useState(true);

  // Tracking state
  const [selectedTicketId, setSelectedTicketId] = useState<string>('');
  const [trackingDetail, setTrackingDetail] = useState<any>(null);
  const [loadingTrack, setLoadingTrack] = useState(false);
  const [followupText, setFollowupText] = useState('');
  const [followupFile, setFollowupFile] = useState<File | null>(null);
  const [submittingFollowup, setSubmittingFollowup] = useState(false);

  // 3-Step Registration Wizard state
  const [regStep, setRegStep] = useState<1 | 2 | 3>(1);
  const [nowClock, setNowClock] = useState<string>(new Date().toLocaleString('en-IN'));
  const [accId, setAccId] = useState(consumer?.consumer_account_id || '');
  const [mobile, setMobile] = useState(consumer?.mobile || '');
  const [email, setEmail] = useState(consumer?.email || '');
  const [consumerCategory, setConsumerCategory] = useState(
    consumer?.default_consumer_category || 'Domestic'
  );
  const [userSelectedCategory, setUserSelectedCategory] = useState('AUTO');
  const [description, setDescription] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [aiPreview, setAiPreview] = useState<any>(null);

  // Dual Location state
  const [geoStatus, setGeoStatus] = useState<'idle' | 'detecting' | 'detected' | 'denied'>('idle');
  const [currLat, setCurrLat] = useState<number | null>(null);
  const [currLng, setCurrLng] = useState<number | null>(null);
  const [currAddress, setCurrAddress] = useState<string>('');
  const [isDifferentLocation, setIsDifferentLocation] = useState<boolean>(false);
  const [probLat, setProbLat] = useState<number>(20.2906);
  const [probLng, setProbLng] = useState<number>(85.8453);
  const [probAddress, setProbAddress] = useState<string>(consumer?.default_address || '');
  const [probArea, setProbArea] = useState<string>('Saheed Nagar');
  const [probDivision, setProbDivision] = useState<string>('Bhubaneswar Central');
  const [segmentRuralUrban, setSegmentRuralUrban] = useState<string>('Urban');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchingLoc, setSearchingLoc] = useState(false);

  const [submittingComplaint, setSubmittingComplaint] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submissionSuccess, setSubmissionSuccess] = useState<any>(null);

  // FAQ & Settings UI state
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [smsAlerts, setSmsAlerts] = useState(true);
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [mySearch, setMySearch] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoadingDash(true);
    try {
      const data = await apiFetch('/api/consumer/dashboard', {}, 'consumer');
      setDashData(data);
      if (!selectedTicketId && data.complaints?.length > 0) {
        setSelectedTicketId(data.complaints[0].ticket_id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingDash(false);
    }
  }, [selectedTicketId]);

  useEffect(() => {
    loadDashboard();
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNowClock(new Date().toLocaleString('en-IN')), 1000);
    return () => clearInterval(t);
  }, []);

  const reverseGeocode = async (lat: number, lng: number): Promise<string> => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
        { headers: { Accept: 'application/json' } }
      );
      if (res.ok) {
        const j = await res.json();
        if (j.display_name) return j.display_name;
      }
    } catch {
      // Fallback gracefully
    }
    return `Pinned Coordinates (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
  };

  const detectCurrentLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoStatus('denied');
      return;
    }
    setGeoStatus('detecting');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCurrLat(lat);
        setCurrLng(lng);
        setGeoStatus('detected');
        const readable = await reverseGeocode(lat, lng);
        setCurrAddress(readable);
        if (!isDifferentLocation) {
          setProbLat(lat);
          setProbLng(lng);
          setProbAddress(readable);
        }
      },
      () => setGeoStatus('denied'),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [isDifferentLocation]);

  useEffect(() => {
    if (section === 'register' && regStep === 2 && geoStatus === 'idle') {
      detectCurrentLocation();
    }
  }, [section, regStep, geoStatus, detectCurrentLocation]);

  useEffect(() => {
    if (section !== 'register' || description.trim().length < 10) {
      setAiPreview(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch(
          '/api/consumer/ai-preview',
          {
            method: 'POST',
            body: JSON.stringify({
              description,
              user_selected_category:
                userSelectedCategory === 'AUTO' ? null : userSelectedCategory,
              consumer_category: consumerCategory,
            }),
          },
          'consumer'
        );
        setAiPreview(res);
      } catch {
        // Ignore transient preview errors
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [description, userSelectedCategory, consumerCategory, section]);

  const loadTrackingDetail = useCallback(async (tId: string) => {
    if (!tId) return;
    setLoadingTrack(true);
    try {
      const data = await apiFetch(`/api/consumer/complaints/${tId}`, {}, 'consumer');
      setTrackingDetail(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingTrack(false);
    }
  }, []);

  useEffect(() => {
    if (section === 'track' && selectedTicketId) {
      loadTrackingDetail(selectedTicketId);
    }
  }, [section, selectedTicketId, loadTrackingDetail]);

  const handleMapPinChange = useCallback(async (lat: number, lng: number) => {
    setProbLat(lat);
    setProbLng(lng);
    const addr = await reverseGeocode(lat, lng);
    setProbAddress(addr);
  }, []);

  const handleToggleDifferentLocation = (diff: boolean) => {
    setIsDifferentLocation(diff);
    if (!diff && currLat !== null && currLng !== null) {
      setProbLat(currLat);
      setProbLng(currLng);
      if (currAddress) setProbAddress(currAddress);
    }
  };

  const handleSearchLocation = async () => {
    if (!searchQuery.trim()) return;
    setSearchingLoc(true);
    setSearchResults([]);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(
          searchQuery
        )}`
      );
      if (res.ok) {
        const list = await res.json();
        setSearchResults(list);
      }
    } catch {
      const q = searchQuery.toLowerCase();
      setSearchResults(
        QUICK_LANDMARKS.filter((l) => l.label.toLowerCase().includes(q)).map((l) => ({
          display_name: l.label,
          lat: String(l.lat),
          lon: String(l.lng),
        }))
      );
    } finally {
      setSearchingLoc(false);
    }
  };

  const handleSubmitComplaint = async () => {
    setSubmitError('');
    setSubmittingComplaint(true);
    try {
      const fd = new FormData();
      fd.append('consumer_account_id', accId);
      fd.append('consumer_mobile', mobile);
      fd.append('consumer_email', email);
      fd.append('consumer_category', consumerCategory);
      fd.append('user_selected_category', userSelectedCategory);
      fd.append('description', description);
      fd.append('is_different_location', isDifferentLocation ? 'true' : 'false');
      if (currLat !== null) fd.append('consumer_curr_lat', String(currLat));
      if (currLng !== null) fd.append('consumer_curr_lng', String(currLng));
      fd.append('consumer_curr_address', currAddress);
      fd.append('problem_lat', String(probLat));
      fd.append('problem_lng', String(probLng));
      fd.append('problem_address', probAddress);
      fd.append('problem_area', probArea);
      fd.append('problem_division', probDivision);
      fd.append('segment_rural_urban', segmentRuralUrban);
      if (attachment) fd.append('attachment', attachment);

      const res = await apiFetch(
        '/api/consumer/complaints',
        { method: 'POST', body: fd },
        'consumer'
      );
      setSubmissionSuccess(res);
      setDescription('');
      setAttachment(null);
      setRegStep(1);
      await loadDashboard();
    } catch (err: any) {
      setSubmitError(err.message);
    } finally {
      setSubmittingComplaint(false);
    }
  };

  const handleFollowupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicketId) return;
    setSubmittingFollowup(true);
    try {
      const fd = new FormData();
      fd.append('remarks', followupText);
      if (followupFile) fd.append('attachment', followupFile);
      await apiFetch(
        `/api/consumer/complaints/${selectedTicketId}/followup`,
        { method: 'POST', body: fd },
        'consumer'
      );
      setFollowupText('');
      setFollowupFile(null);
      await loadTrackingDetail(selectedTicketId);
      await loadDashboard();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmittingFollowup(false);
    }
  };

  const unreadCount = dashData?.notifications?.filter((n: any) => !n.is_read).length || 0;

  const openSection = (next: ConsumerSection) => {
    setSection(next);
    setMobileMenuOpen(false);
    setSubmissionSuccess(null);
    if (next === 'notifications' && unreadCount > 0) {
      apiFetch('/api/consumer/notifications/read', { method: 'POST' }, 'consumer').then(loadDashboard);
    }
  };

  const tokenQuery = getConsumerToken()
    ? `?token=${encodeURIComponent(getConsumerToken()!)}`
    : '';

  const navGroups = [
    {
      label: 'Main',
      items: [
        { id: 'dashboard' as ConsumerSection, label: 'Dashboard', icon: LayoutDashboard },
        { id: 'register' as ConsumerSection, label: 'Register New Complaint', icon: FilePlus2 },
        { id: 'my-complaints' as ConsumerSection, label: 'My Complaints', icon: ClipboardList },
        { id: 'track' as ConsumerSection, label: 'Track Complaint', icon: SearchCheck },
      ],
    },
    {
      label: 'Services',
      items: [
        { id: 'history' as ConsumerSection, label: 'Complaint History', icon: History },
        { id: 'notifications' as ConsumerSection, label: 'Notifications', icon: Bell, badge: unreadCount },
        { id: 'help' as ConsumerSection, label: 'Help and Support', icon: HelpCircle },
        { id: 'faq' as ConsumerSection, label: 'FAQs', icon: BookOpen },
      ],
    },
    {
      label: 'Account',
      items: [
        { id: 'profile' as ConsumerSection, label: 'My Profile', icon: User },
        { id: 'consumer-details' as ConsumerSection, label: 'Consumer Details', icon: IdCard },
        { id: 'settings' as ConsumerSection, label: 'Settings', icon: Settings },
      ],
    },
  ];

  const allComplaints = dashData?.complaints || [];
  const filteredMyComplaints = allComplaints.filter((c: any) => {
    if (!mySearch.trim()) return true;
    const s = mySearch.toLowerCase();
    return (
      c.ticket_id?.toLowerCase().includes(s) ||
      c.final_category?.toLowerCase().includes(s) ||
      c.problem_address?.toLowerCase().includes(s)
    );
  });

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#174C3C] text-[#F8F5ED]">
      {/* Brand */}
      <div className="px-4 h-16 flex items-center justify-between border-b border-white/10">
        <button
          onClick={onBackToGateway}
          className="flex items-center gap-2.5 text-left cursor-pointer overflow-hidden"
        >
          <div className="w-8 h-8 rounded-xl bg-[#D6AD60]/20 border border-[#D6AD60]/40 text-[#D6AD60] flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4" />
          </div>
          {!sidebarCollapsed && (
            <div className="truncate">
              <span className="font-serif-editorial font-bold text-base block leading-tight">
                Vidyut Seva
              </span>
              <span className="text-[10px] text-[#DCE8DA]/75 uppercase tracking-wider">
                Consumer Portal
              </span>
            </div>
          )}
        </button>
        <button
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          className="hidden lg:flex p-1.5 rounded-lg text-[#DCE8DA]/80 hover:bg-white/10 cursor-pointer"
          title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        >
          {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation Groups */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            {!sidebarCollapsed && (
              <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#DCE8DA]/55">
                {group.label}
              </div>
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => openSection(item.id)}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#F8F5ED] text-[#174C3C] shadow-xs'
                        : 'text-[#DCE8DA]/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
                    {!sidebarCollapsed && item.badge ? (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#C96F50] text-white text-[10px] font-bold">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Logout */}
      <div className="p-3 border-t border-white/10">
        <button
          onClick={() => {
            setConsumerToken(null);
            onLogout();
          }}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-[#DCE8DA]/80 hover:bg-[#783D4B] hover:text-white transition cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!sidebarCollapsed && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F5ED] text-[#242824] flex">
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-300 sticky top-0 h-screen ${
          sidebarCollapsed ? 'w-18' : 'w-64'
        }`}
      >
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full shadow-2xl">{renderSidebarContent()}</div>
          <div
            className="flex-1 bg-[#242824]/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Minimal Top Bar */}
        <header className="h-16 bg-[#F8F5ED]/95 backdrop-blur-sm border-b border-[#EFE9DC] px-4 sm:px-8 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-[#EFE9DC] text-[#174C3C] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-[#242824]/60">
              <span className="font-semibold text-[#174C3C]">{consumer?.name}</span> ·{' '}
              <span className="font-mono">{consumer?.consumer_account_id}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => openSection('notifications')}
              className="relative p-2 rounded-xl bg-[#EFE9DC] hover:bg-[#DCE8DA] text-[#174C3C] transition cursor-pointer"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#C96F50] text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
            {section !== 'register' && (
              <button
                onClick={() => openSection('register')}
                className="px-3.5 py-2 rounded-xl bg-[#174C3C] hover:bg-[#10382C] text-[#F8F5ED] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#D6AD60]" />
                <span className="hidden sm:inline">Register Complaint</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-7 animate-fade-up">
          {/* ========================================================= */}
          {/* 1. CLEAN CONSUMER DASHBOARD                               */}
          {/* ========================================================= */}
          {section === 'dashboard' && (
            <div className="space-y-7">
              <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6 sm:p-8 flex flex-wrap justify-between items-center gap-5 shadow-xs">
                <div>
                  <span className="text-xs uppercase tracking-[0.14em] font-bold text-[#239B75]">
                    Consumer Overview
                  </span>
                  <h1 className="heading-editorial text-3xl sm:text-4xl text-[#174C3C] mt-1">
                    Welcome back, {consumer?.name}
                  </h1>
                  <p className="text-sm text-[#242824]/70 mt-1">
                    Need help with your electricity supply? Register a complaint or check recent updates below.
                  </p>
                </div>
                <button
                  onClick={() => openSection('register')}
                  className="px-6 py-3.5 rounded-xl bg-[#174C3C] hover:bg-[#10382C] text-[#F8F5ED] font-semibold text-sm inline-flex items-center gap-2 shadow-md hover:-translate-y-0.5 transition cursor-pointer"
                >
                  <FilePlus2 className="w-5 h-5 text-[#D6AD60]" />
                  <span>Register New Complaint</span>
                </button>
              </div>

              {/* Compact 3-Card Summary */}
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="bg-white rounded-2xl border border-[#EFE9DC] p-5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#242824]/55">
                    Total Complaints
                  </div>
                  <div className="text-3xl font-extrabold text-[#174C3C] mt-1.5">
                    {loadingDash ? '…' : <CountUp value={dashData?.stats?.total_submitted ?? 0} />}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#D6AD60]/50 p-5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#C96F50]">
                    Pending / In Progress
                  </div>
                  <div className="text-3xl font-extrabold text-[#C96F50] mt-1.5">
                    {loadingDash ? (
                      '…'
                    ) : (
                      <CountUp
                        value={
                          (dashData?.stats?.pending_count ?? 0) +
                          (dashData?.stats?.processing_count ?? 0)
                        }
                      />
                    )}
                  </div>
                </div>
                <div className="bg-[#DCE8DA]/60 rounded-2xl border border-[#239B75]/30 p-5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#174C3C]">
                    Resolved Complaints
                  </div>
                  <div className="text-3xl font-extrabold text-[#239B75] mt-1.5">
                    {loadingDash ? '…' : <CountUp value={dashData?.stats?.resolved_count ?? 0} />}
                  </div>
                </div>
              </div>

              {/* Recent Updates */}
              <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="heading-editorial text-xl text-[#174C3C]">
                    Recent Complaint Updates
                  </h2>
                  <button
                    onClick={() => openSection('my-complaints')}
                    className="text-xs font-semibold text-[#174C3C] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    View all complaints <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {!dashData?.recent_updates?.length ? (
                  <p className="text-sm text-[#242824]/60 py-6 text-center">
                    No complaint updates yet. Click “Register New Complaint” above whenever you need assistance.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EFE9DC]">
                    {dashData.recent_updates.slice(0, 5).map((u: any) => (
                      <div
                        key={u.id}
                        onClick={() => {
                          setSelectedTicketId(u.ticket_id);
                          openSection('track');
                        }}
                        className="py-3.5 flex flex-wrap justify-between items-start gap-3 hover:bg-[#F8F5ED] px-3 -mx-3 rounded-xl cursor-pointer transition"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#174C3C]">
                              {u.ticket_id}
                            </span>
                            <span className="text-xs font-semibold text-[#242824]">
                              {u.action_title}
                            </span>
                          </div>
                          {u.remarks && (
                            <p className="text-xs text-[#242824]/65 mt-0.5 line-clamp-1">
                              {u.remarks}
                            </p>
                          )}
                        </div>
                        <span className="text-[11px] text-[#242824]/50 whitespace-nowrap">
                          {formatDateTime(u.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* 2. DISTRACTION-FREE 3-STEP COMPLAINT REGISTRATION         */}
          {/* ========================================================= */}
          {section === 'register' && (
            <div className="max-w-3xl mx-auto">
              {submissionSuccess ? (
                <div className="bg-white rounded-3xl border-2 border-[#239B75]/40 shadow-sm p-7 space-y-5 animate-fade-up">
                  <div className="flex items-start gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-[#DCE8DA] text-[#174C3C] flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-7 h-7 text-[#239B75]" />
                    </div>
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-[#239B75]">
                        Complaint Registered Successfully
                      </span>
                      <h2 className="heading-editorial text-3xl text-[#174C3C]">
                        Ticket {submissionSuccess.ticket_id}
                      </h2>
                      <p className="text-sm text-[#242824]/70 mt-0.5">
                        Your complaint has been logged and assigned to the responsible electricity office.
                      </p>
                    </div>
                  </div>

                  {submissionSuccess.is_safety_critical && (
                    <div className="p-4 rounded-2xl bg-[#783D4B] text-[#F8F5ED] text-xs flex items-start gap-3">
                      <ShieldAlert className="w-5 h-5 text-[#D6AD60] shrink-0 mt-0.5" />
                      <div>
                        <strong className="block font-bold text-sm text-[#D6AD60]">
                          Critical Safety Escalation Active
                        </strong>
                        Hazards detected: {submissionSuccess.safety_hazards?.join(', ')}. Escalated immediately for emergency dispatch. Keep a safe distance.
                      </div>
                    </div>
                  )}

                  <div className="grid sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-2xl bg-[#F8F5ED] border border-[#EFE9DC]">
                      <div className="uppercase text-[10px] font-bold text-[#242824]/55">
                        Assigned Office &amp; Category
                      </div>
                      <div className="font-bold text-sm text-[#174C3C] mt-1">
                        {submissionSuccess.assigned_office?.name || 'Division Triage Desk'}
                      </div>
                      <div className="text-[#242824]/70 mt-0.5">
                        {submissionSuccess.final_category} · Priority: <strong>{submissionSuccess.priority}</strong>
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#DCE8DA]/50 border border-[#239B75]/30">
                      <div className="uppercase text-[10px] font-bold text-[#174C3C]">
                        Estimated vs. Official SLA Deadline
                      </div>
                      <div className="font-bold text-sm text-[#174C3C] mt-1">
                        Est. ~{submissionSuccess.predicted_resolution_hours}h (by {formatDateTime(submissionSuccess.predicted_resolution_at)})
                      </div>
                      <div className="text-[#242824]/75 mt-0.5">
                        Official Regulatory Deadline: <strong>{submissionSuccess.official_sla_hours}h</strong> ({formatDateTime(submissionSuccess.official_deadline_at)})
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      onClick={() => {
                        setSelectedTicketId(submissionSuccess.ticket_id);
                        openSection('track');
                      }}
                      className="px-5 py-2.5 rounded-xl bg-[#174C3C] hover:bg-[#10382C] text-[#F8F5ED] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>Track This Complaint</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setSubmissionSuccess(null)}
                      className="px-4 py-2.5 rounded-xl bg-[#EFE9DC] text-[#174C3C] font-semibold text-sm hover:bg-[#DCE8DA] cursor-pointer"
                    >
                      Register Another Complaint
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-3xl border border-[#EFE9DC] shadow-sm p-6 sm:p-8 space-y-6">
                  <div>
                    <h1 className="heading-editorial text-3xl text-[#174C3C]">
                      Register a Complaint
                    </h1>
                    <p className="text-xs text-[#242824]/65 mt-1">
                      Complete the three steps below. Date, time, and location are detected automatically.
                    </p>
                  </div>

                  {/* 3-Step Progress Indicator */}
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { num: 1, title: 'Complaint Details' },
                      { num: 2, title: 'Problem Location' },
                      { num: 3, title: 'Review & Submit' },
                    ].map((s) => (
                      <button
                        key={s.num}
                        type="button"
                        onClick={() => {
                          if (s.num < regStep) setRegStep(s.num as 1 | 2 | 3);
                        }}
                        className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                          regStep === s.num
                            ? 'bg-[#174C3C] text-[#F8F5ED] border-[#174C3C]'
                            : regStep > s.num
                            ? 'bg-[#DCE8DA] text-[#174C3C] border-[#239B75]/30'
                            : 'bg-[#F8F5ED] text-[#242824]/50 border-[#EFE9DC]'
                        }`}
                      >
                        <div className="text-[10px] uppercase font-bold opacity-75">Step {s.num}</div>
                        <div className="text-xs font-bold mt-0.5 truncate">{s.title}</div>
                      </button>
                    ))}
                  </div>

                  {submitError && (
                    <div className="p-3.5 rounded-xl bg-[#783D4B]/10 border border-[#783D4B]/30 text-[#783D4B] text-xs font-semibold">
                      {submitError}
                    </div>
                  )}

                  {/* STEP 1: COMPLAINT DETAILS */}
                  {regStep === 1 && (
                    <div className="space-y-5 animate-fade-up">
                      <div className="p-3.5 rounded-2xl bg-[#F8F5ED] border border-[#EFE9DC] grid sm:grid-cols-3 gap-3 text-xs">
                        <div>
                          <label className="block text-[10px] uppercase font-bold text-[#242824]/55 mb-1">
                            Consumer ID
                          </label>
                          <input
                            type="text"
                            value={accId}
                            onChange={(e) => setAccId(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-[#EFE9DC] rounded-lg font-mono font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase font-bold text-[#242824]/55 mb-1">
                            Mobile Number
                          </label>
                          <input
                            type="tel"
                            value={mobile}
                            onChange={(e) => setMobile(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-[#EFE9DC] rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase font-bold text-[#242824]/55 mb-1">
                            Email Address
                          </label>
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-[#EFE9DC] rounded-lg"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#174C3C] uppercase mb-1.5">
                          Describe the Electricity Problem *
                        </label>
                        <textarea
                          rows={4}
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder="Explain what happened, when it started, and any visible fault (e.g., no power in street, low voltage, faulty meter, or sparking wire)..."
                          className="w-full px-4 py-3 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#174C3C]"
                        />
                      </div>

                      {aiPreview && (
                        <div
                          className={`p-3.5 rounded-2xl border text-xs ${
                            aiPreview.is_safety_critical
                              ? 'bg-[#783D4B] text-[#F8F5ED] border-[#783D4B]'
                              : 'bg-[#DCE8DA]/60 text-[#174C3C] border-[#239B75]/30'
                          }`}
                        >
                          <div className="flex flex-wrap justify-between items-center gap-2 font-bold">
                            <span className="inline-flex items-center gap-1.5">
                              {aiPreview.is_safety_critical ? (
                                <ShieldAlert className="w-4 h-4 text-[#D6AD60]" />
                              ) : (
                                <Sparkles className="w-4 h-4 text-[#239B75]" />
                              )}
                              <span>
                                Suggested Category: {aiPreview.predicted_category} (
                                {(aiPreview.confidence_score * 100).toFixed(0)}%)
                              </span>
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[11px]">
                              Priority: {aiPreview.determined_priority}
                            </span>
                          </div>
                          {aiPreview.is_safety_critical && (
                            <p className="mt-1 text-[#D6AD60] font-semibold">
                              Safety Hazard Detected ({aiPreview.safety_hazards?.join(', ')}) — Will be escalated immediately.
                            </p>
                          )}
                        </div>
                      )}

                      <div className="grid sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-[#174C3C] uppercase mb-1.5">
                            Complaint Category
                          </label>
                          <select
                            value={userSelectedCategory}
                            onChange={(e) => setUserSelectedCategory(e.target.value)}
                            className="w-full px-3.5 py-2.5 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                          >
                            <option value="AUTO">✨ Automatic AI Classification (Recommended)</option>
                            {REGULATORY_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#174C3C] uppercase mb-1.5">
                            Consumer Category
                          </label>
                          <select
                            value={consumerCategory}
                            onChange={(e) => setConsumerCategory(e.target.value)}
                            className="w-full px-3.5 py-2.5 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                          >
                            <option value="Domestic">Domestic</option>
                            <option value="Commercial">Commercial</option>
                            <option value="Industrial">Industrial</option>
                            <option value="Agricultural">Agricultural</option>
                            <option value="Institutional / Essential Services">
                              Institutional / Essential Services
                            </option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#174C3C] uppercase mb-1.5">
                          Attach Photo or Bill Copy (Optional)
                        </label>
                        <input
                          type="file"
                          accept=".png,.jpg,.jpeg,.webp,.pdf"
                          onChange={(e) => setAttachment(e.target.files?.[0] || null)}
                          className="w-full text-xs file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:bg-[#EFE9DC] file:text-[#174C3C] file:font-semibold"
                        />
                      </div>

                      <div className="flex justify-end pt-3 border-t border-[#EFE9DC]">
                        <button
                          type="button"
                          onClick={() => {
                            if (description.trim().length < 8) {
                              setSubmitError('Please describe the electricity problem (at least 8 characters).');
                              return;
                            }
                            setSubmitError('');
                            setRegStep(2);
                          }}
                          className="px-6 py-3 rounded-xl bg-[#174C3C] hover:bg-[#10382C] text-[#F8F5ED] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                        >
                          <span>Continue to Problem Location</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* STEP 2: PROBLEM LOCATION */}
                  {regStep === 2 && (
                    <div className="space-y-4 animate-fade-up">
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <span className="text-xs text-[#242824]/70">
                          Pin where the electricity fault exists—even if you are reporting from another place.
                        </span>
                        <button
                          type="button"
                          onClick={detectCurrentLocation}
                          className="px-3 py-1.5 rounded-xl bg-[#DCE8DA] text-[#174C3C] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#239B75] hover:text-white transition cursor-pointer"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>
                            {geoStatus === 'detecting' ? 'Detecting GPS...' : 'Detect My Location'}
                          </span>
                        </button>
                      </div>

                      {geoStatus === 'denied' && (
                        <div className="p-3 rounded-xl bg-[#EFE9DC] border border-[#D6AD60] text-xs flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 text-[#C96F50] shrink-0" />
                          <span>
                            Location permission unavailable. Enter the problem address manually or click on the map below.
                          </span>
                        </div>
                      )}

                      <div className="p-4 rounded-2xl bg-[#F8F5ED] border border-[#EFE9DC]">
                        <div className="text-xs font-bold text-[#174C3C] mb-2">
                          Is the complaint location different from your current location?
                        </div>
                        <div className="grid sm:grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleToggleDifferentLocation(false)}
                            className={`p-3 rounded-xl border text-left text-xs cursor-pointer transition ${
                              !isDifferentLocation
                                ? 'bg-[#DCE8DA] border-[#174C3C] font-semibold'
                                : 'bg-white border-[#EFE9DC]'
                            }`}
                          >
                            No — Same as my current location
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleDifferentLocation(true)}
                            className={`p-3 rounded-xl border text-left text-xs cursor-pointer transition ${
                              isDifferentLocation
                                ? 'bg-[#EFE9DC] border-[#C96F50] font-semibold'
                                : 'bg-white border-[#EFE9DC]'
                            }`}
                          >
                            Yes — Report a different problem location
                          </button>
                        </div>
                      </div>

                      {/* Search & Quick Landmarks */}
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSearchLocation();
                            }
                          }}
                          placeholder="Search locality, street, or landmark..."
                          className="flex-1 min-w-[200px] px-3.5 py-2 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                        />
                        <button
                          type="button"
                          onClick={handleSearchLocation}
                          disabled={searchingLoc}
                          className="px-4 py-2 rounded-xl bg-[#242824] text-[#F8F5ED] text-xs font-bold cursor-pointer"
                        >
                          {searchingLoc ? 'Searching...' : 'Search'}
                        </button>
                      </div>

                      {searchResults.length > 0 && (
                        <div className="bg-white border border-[#EFE9DC] rounded-xl divide-y divide-[#EFE9DC] max-h-36 overflow-y-auto text-xs">
                          {searchResults.map((item, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setProbLat(Number(parseFloat(item.lat).toFixed(6)));
                                setProbLng(Number(parseFloat(item.lon).toFixed(6)));
                                setProbAddress(item.display_name);
                                setSearchResults([]);
                              }}
                              className="w-full text-left px-3 py-2 hover:bg-[#F8F5ED] flex items-center gap-2 cursor-pointer"
                            >
                              <MapPin className="w-3.5 h-3.5 text-[#C96F50] shrink-0" />
                              <span className="truncate">{item.display_name}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {QUICK_LANDMARKS.map((lm) => (
                          <button
                            key={lm.label}
                            type="button"
                            onClick={() => {
                              setProbLat(lm.lat);
                              setProbLng(lm.lng);
                              setProbAddress(lm.label);
                              setProbArea(lm.area);
                              setProbDivision(lm.div);
                              setSegmentRuralUrban(lm.rural);
                            }}
                            className="px-2.5 py-1 rounded-full bg-[#EFE9DC] hover:bg-[#DCE8DA] text-[#174C3C] font-medium cursor-pointer"
                          >
                            {lm.label}
                          </button>
                        ))}
                      </div>

                      <LocationPickerMap
                        currLat={currLat}
                        currLng={currLng}
                        probLat={probLat}
                        probLng={probLng}
                        isDifferentLocation={isDifferentLocation}
                        onSelectProblemCoords={handleMapPinChange}
                        heightClass="h-64"
                      />

                      <div className="grid sm:grid-cols-2 gap-3 text-xs">
                        <div className="sm:col-span-2">
                          <label className="block font-bold text-[#174C3C] uppercase mb-1">
                            Actual Problem Address * (Editable)
                          </label>
                          <input
                            type="text"
                            required
                            value={probAddress}
                            onChange={(e) => setProbAddress(e.target.value)}
                            placeholder="Plot / Pole No., Landmark, Street"
                            className="w-full px-3.5 py-2 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-[#174C3C] uppercase mb-1">
                            Service Division
                          </label>
                          <select
                            value={probDivision}
                            onChange={(e) => setProbDivision(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                          >
                            <option value="Bhubaneswar Central">Bhubaneswar Central</option>
                            <option value="Cuttack City">Cuttack City</option>
                            <option value="Khordha Rural">Khordha Rural</option>
                            <option value="Puri Coastal">Puri Coastal</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-bold text-[#174C3C] uppercase mb-1">
                            Area Type
                          </label>
                          <select
                            value={segmentRuralUrban}
                            onChange={(e) => setSegmentRuralUrban(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                          >
                            <option value="Urban">Urban Feeder</option>
                            <option value="Rural">Rural Feeder</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex justify-between pt-3 border-t border-[#EFE9DC]">
                        <button
                          type="button"
                          onClick={() => setRegStep(1)}
                          className="px-4 py-2.5 rounded-xl bg-[#EFE9DC] text-[#242824] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4" /> Back
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!probAddress.trim()) {
                              setSubmitError('Please enter or pin the electricity problem address.');
                              return;
                            }
                            setSubmitError('');
                            setRegStep(3);
                          }}
                          className="px-6 py-2.5 rounded-xl bg-[#174C3C] hover:bg-[#10382C] text-[#F8F5ED] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                        >
                          <span>Review &amp; Confirm</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* STEP 3: REVIEW & SUBMIT */}
                  {regStep === 3 && (
                    <div className="space-y-5 animate-fade-up">
                      <div className="p-4 rounded-2xl bg-[#EFE9DC]/70 border border-[#D6AD60]/50 flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-2 font-semibold text-[#174C3C]">
                          <Clock className="w-4 h-4" /> Auto-Captured Date &amp; Time
                        </span>
                        <span className="font-mono font-bold text-[#242824]">{nowClock}</span>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-4 text-xs">
                        <div className="p-4 rounded-2xl bg-[#F8F5ED] border border-[#EFE9DC] space-y-1.5">
                          <div className="text-[10px] font-bold uppercase text-[#242824]/55">
                            Complaint Summary
                          </div>
                          <div><strong>Consumer:</strong> {consumer?.name} ({accId})</div>
                          <div><strong>Consumer Type:</strong> {consumerCategory}</div>
                          <div>
                            <strong>Category:</strong>{' '}
                            {userSelectedCategory === 'AUTO'
                              ? `Auto-Detect (${aiPreview?.predicted_category || 'AI Classified on submit'})`
                              : userSelectedCategory}
                          </div>
                          <div className="pt-1 text-[#242824]/80">“{description}”</div>
                        </div>

                        <div className="p-4 rounded-2xl bg-[#F8F5ED] border border-[#C96F50]/40 space-y-1.5">
                          <div className="text-[10px] font-bold uppercase text-[#C96F50]">
                            Confirmed Problem Location
                          </div>
                          <div className="font-bold text-sm text-[#242824]">{probAddress}</div>
                          <div>{probDivision} ({segmentRuralUrban})</div>
                          <div className="font-mono text-[11px] text-[#242824]/60">
                            Pin: {probLat.toFixed(5)}, {probLng.toFixed(5)}
                          </div>
                          {isDifferentLocation && (
                            <div className="text-[11px] text-[#783D4B] font-semibold">
                              Remote Report · Consumer at: {currAddress || 'different GPS location'}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex justify-between pt-3 border-t border-[#EFE9DC]">
                        <button
                          type="button"
                          onClick={() => setRegStep(2)}
                          className="px-4 py-2.5 rounded-xl bg-[#EFE9DC] text-[#242824] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4" /> Edit Location
                        </button>
                        <button
                          type="button"
                          onClick={handleSubmitComplaint}
                          disabled={submittingComplaint}
                          className="px-7 py-3 rounded-xl bg-[#174C3C] hover:bg-[#10382C] text-[#F8F5ED] text-sm font-bold shadow-md transition disabled:opacity-50 cursor-pointer"
                        >
                          {submittingComplaint ? 'Submitting Complaint...' : 'Confirm & Submit Complaint'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* 3. MY COMPLAINTS / HISTORY LIST                           */}
          {/* ========================================================= */}
          {(section === 'my-complaints' || section === 'history') && (
            <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6 space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <h1 className="heading-editorial text-2xl text-[#174C3C]">
                    {section === 'history' ? 'Resolved Complaint History' : 'My Registered Complaints'}
                  </h1>
                  <p className="text-xs text-[#242824]/60">
                    Click any ticket to open its visual progress tracker and timeline.
                  </p>
                </div>
                <input
                  type="text"
                  value={mySearch}
                  onChange={(e) => setMySearch(e.target.value)}
                  placeholder="Search Ticket ID or address..."
                  className="px-3.5 py-2 text-xs bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl w-64"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#EFE9DC] text-[#242824]/60 uppercase text-[11px]">
                      <th className="py-3 pr-3">Ticket ID</th>
                      <th className="py-3 pr-3">Category</th>
                      <th className="py-3 pr-3">Problem Location</th>
                      <th className="py-3 pr-3">Registered</th>
                      <th className="py-3 pr-3">Status</th>
                      <th className="py-3">Track</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE9DC]">
                    {(section === 'history'
                      ? filteredMyComplaints.filter((c: any) => c.current_status === 'Resolved')
                      : filteredMyComplaints
                    ).map((c: any) => (
                      <tr key={c.ticket_id} className="hover:bg-[#F8F5ED]">
                        <td className="py-3 pr-3 font-mono font-bold text-[#174C3C]">
                          {c.ticket_id}
                          {c.is_safety_critical ? (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#783D4B] text-[#F8F5ED] text-[10px] font-sans">
                              SAFETY
                            </span>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3 font-semibold">{c.final_category}</td>
                        <td className="py-3 pr-3 text-[#242824]/70 max-w-[220px] truncate">
                          {c.problem_address}
                        </td>
                        <td className="py-3 pr-3 text-[#242824]/60 whitespace-nowrap">
                          {formatDateTime(c.registered_at)}
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              c.current_status === 'Resolved'
                                ? 'bg-[#DCE8DA] text-[#174C3C]'
                                : 'bg-[#EFE9DC] text-[#C96F50]'
                            }`}
                          >
                            {c.current_status}
                          </span>
                        </td>
                        <td className="py-3">
                          <button
                            onClick={() => {
                              setSelectedTicketId(c.ticket_id);
                              openSection('track');
                            }}
                            className="font-bold text-[#174C3C] hover:underline cursor-pointer"
                          >
                            Track →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* 4. DEDICATED COMPLAINT TRACKING PAGE                      */}
          {/* ========================================================= */}
          {section === 'track' && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-[#EFE9DC] p-4 flex flex-wrap items-center justify-between gap-3">
                <h1 className="heading-editorial text-2xl text-[#174C3C]">Track Complaint</h1>
                <select
                  value={selectedTicketId}
                  onChange={(e) => setSelectedTicketId(e.target.value)}
                  className="px-3.5 py-2 text-xs font-mono font-bold bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                >
                  {allComplaints.map((c: any) => (
                    <option key={c.ticket_id} value={c.ticket_id}>
                      {c.ticket_id} — {c.final_category} ({c.current_status})
                    </option>
                  ))}
                </select>
              </div>

              {loadingTrack || !trackingDetail?.complaint ? (
                <div className="bg-white rounded-3xl border border-[#EFE9DC] p-10 text-center text-sm text-[#242824]/60">
                  {loadingTrack ? 'Loading live complaint tracker...' : 'Select a complaint to view progress.'}
                </div>
              ) : (
                (() => {
                  const c = trackingDetail.complaint;
                  const stages: string[] = trackingDetail.stages || [];
                  const currentIdx = Math.max(0, stages.indexOf(c.current_status));
                  return (
                    <div className="space-y-6">
                      <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6 space-y-6">
                        <div className="flex flex-wrap justify-between items-start gap-3 pb-4 border-b border-[#EFE9DC]">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xl font-extrabold text-[#174C3C]">
                                {c.ticket_id}
                              </span>
                              {c.is_safety_critical ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-[#783D4B] text-[#F8F5ED] text-[11px] font-bold">
                                  SAFETY PRIORITY
                                </span>
                              ) : null}
                            </div>
                            <p className="text-sm font-semibold text-[#C96F50] mt-0.5">
                              {c.final_category} · {c.consumer_category}
                            </p>
                          </div>
                          <div className="text-right text-xs">
                            <span className="inline-block px-3 py-1 rounded-full bg-[#DCE8DA] text-[#174C3C] font-bold">
                              {c.current_status}
                            </span>
                            <div className="text-[#242824]/55 mt-1">
                              Registered: {formatDateTime(c.registered_at)}
                            </div>
                          </div>
                        </div>

                        {/* 6-Stage Progress Tracker */}
                        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                          {stages.map((st, idx) => {
                            const done = c.current_status === 'Resolved' || idx <= currentIdx;
                            const isCur = c.current_status === st;
                            return (
                              <div
                                key={st}
                                className={`p-3 rounded-2xl border text-center text-xs transition ${
                                  isCur
                                    ? 'bg-[#174C3C] text-[#F8F5ED] border-[#174C3C] font-bold'
                                    : done
                                    ? 'bg-[#DCE8DA] text-[#174C3C] border-[#239B75]/30 font-semibold'
                                    : 'bg-[#F8F5ED] text-[#242824]/45 border-[#EFE9DC]'
                                }`}
                              >
                                <div className="text-[10px] opacity-75">Step {idx + 1}</div>
                                <div className="mt-0.5 leading-tight">{st}</div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="grid sm:grid-cols-3 gap-4 text-xs">
                          <div className="p-4 rounded-2xl bg-[#F8F5ED] border border-[#EFE9DC]">
                            <div className="font-bold uppercase text-[10px] text-[#C96F50] flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5" /> Problem Location
                            </div>
                            <div className="font-bold text-[#242824] mt-1">{c.problem_address}</div>
                            <div className="text-[#242824]/60 mt-1">{c.problem_division}</div>
                          </div>
                          <div className="p-4 rounded-2xl bg-[#F8F5ED] border border-[#EFE9DC]">
                            <div className="font-bold uppercase text-[10px] text-[#174C3C] flex items-center gap-1">
                              <Building2 className="w-3.5 h-3.5" /> Assigned Office &amp; Crew
                            </div>
                            <div className="font-bold text-[#242824] mt-1">
                              {c.assigned_office_name || 'Pending'}
                            </div>
                            <div className="text-[#242824]/65 mt-1">
                              Officer: {c.assigned_officer_name || 'Duty Queue'} · Tech:{' '}
                              {c.assigned_technician_name || 'Awaiting Dispatch'}
                            </div>
                          </div>
                          <div className="p-4 rounded-2xl bg-[#EFE9DC]/70 border border-[#D6AD60]/50">
                            <div className="font-bold uppercase text-[10px] text-[#174C3C]">
                              Estimated vs. Official Deadline
                            </div>
                            <div className="mt-1">
                              Est. Resolution: <strong>~{c.predicted_resolution_hours}h</strong>
                            </div>
                            <div className="mt-0.5 text-[#783D4B]">
                              Official SLA: <strong>{c.official_sla_hours}h</strong> ({formatDateTime(c.official_deadline_at)})
                            </div>
                          </div>
                        </div>

                        <div className="p-4 rounded-2xl bg-[#F8F5ED] text-sm text-[#242824]/85">
                          <div className="text-[10px] uppercase font-bold text-[#242824]/55 mb-1">
                            Complaint Description
                          </div>
                          {c.description}
                        </div>
                      </div>

                      {/* History & Followup */}
                      <div className="grid md:grid-cols-5 gap-6">
                        <div className="md:col-span-3 bg-white rounded-3xl border border-[#EFE9DC] p-5">
                          <h3 className="heading-editorial text-lg text-[#174C3C] mb-4">
                            Timestamped Updates
                          </h3>
                          <div className="space-y-4">
                            {trackingDetail.history?.map((h: any) => (
                              <div key={h.id} className="pl-4 border-l-2 border-[#239B75]/40 relative text-xs">
                                <span className="w-2.5 h-2.5 rounded-full bg-[#174C3C] absolute -left-[6px] top-1" />
                                <div className="flex justify-between text-[11px] text-[#242824]/55">
                                  <span className="font-semibold text-[#174C3C]">{h.actor_name}</span>
                                  <span>{formatDateTime(h.created_at)}</span>
                                </div>
                                <div className="font-bold text-[#242824] mt-0.5">{h.action_title}</div>
                                {h.remarks && <p className="text-[#242824]/70 mt-0.5">{h.remarks}</p>}
                                {h.attachment_path && (
                                  <a
                                    href={`/api/uploads/${h.attachment_path}${tokenQuery}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 mt-1 text-[#C96F50] font-semibold hover:underline"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    {h.attachment_name || 'View Attachment'}
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="md:col-span-2 bg-white rounded-3xl border border-[#EFE9DC] p-5 h-fit">
                          <h3 className="heading-editorial text-lg text-[#174C3C] mb-2">
                            Add Info or Photo
                          </h3>
                          <form onSubmit={handleFollowupSubmit} className="space-y-3">
                            <textarea
                              rows={3}
                              value={followupText}
                              onChange={(e) => setFollowupText(e.target.value)}
                              placeholder="Share pole number, landmark, or status note..."
                              className="w-full px-3 py-2 text-xs bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                            />
                            <input
                              type="file"
                              accept=".png,.jpg,.jpeg,.webp,.pdf"
                              onChange={(e) => setFollowupFile(e.target.files?.[0] || null)}
                              className="w-full text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#EFE9DC] file:text-[#174C3C] file:font-semibold"
                            />
                            <button
                              type="submit"
                              disabled={submittingFollowup}
                              className="w-full py-2.5 rounded-xl bg-[#174C3C] hover:bg-[#10382C] text-[#F8F5ED] font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>{submittingFollowup ? 'Sending...' : 'Send Update'}</span>
                            </button>
                          </form>
                        </div>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* 5. NOTIFICATIONS / HELP / FAQ / ACCOUNT PAGES             */}
          {/* ========================================================= */}
          {section === 'notifications' && (
            <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6 space-y-4">
              <h1 className="heading-editorial text-2xl text-[#174C3C]">Notifications</h1>
              {!dashData?.notifications?.length ? (
                <p className="text-sm text-[#242824]/60">You have no notifications.</p>
              ) : (
                <div className="divide-y divide-[#EFE9DC]">
                  {dashData.notifications.map((n: any) => (
                    <div key={n.id} className="py-3.5">
                      <div className="flex justify-between text-xs">
                        <strong className="text-[#174C3C]">{n.title}</strong>
                        <span className="text-[#242824]/50">{formatDateTime(n.created_at)}</span>
                      </div>
                      <p className="text-xs text-[#242824]/75 mt-1">{n.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === 'help' && (
            <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6 space-y-5">
              <h1 className="heading-editorial text-2xl text-[#174C3C]">Help and Support</h1>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl bg-[#783D4B] text-[#F8F5ED] space-y-2">
                  <div className="flex items-center gap-2 font-bold text-[#D6AD60]">
                    <PhoneCall className="w-5 h-5" /> 24×7 Emergency Helpline: 1912
                  </div>
                  <p className="text-xs text-[#F8F5ED]/85 leading-relaxed">
                    Call immediately for fallen live wires, transformer fires, electric shock incidents, or exposed overhead conductors.
                  </p>
                </div>
                <div className="p-5 rounded-2xl bg-[#F8F5ED] border border-[#EFE9DC] space-y-2">
                  <div className="font-bold text-[#174C3C]">Consumer Care Desk</div>
                  <p className="text-xs text-[#242824]/75 leading-relaxed">
                    Email: support@vidyutseva.gov.in<br />
                    Office Hours: Mon–Sat, 9:00 AM – 6:00 PM (Online portal active 24×7).
                  </p>
                </div>
              </div>
            </div>
          )}

          {section === 'faq' && (
            <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6 space-y-4">
              <h1 className="heading-editorial text-2xl text-[#174C3C]">
                Frequently Asked Questions
              </h1>
              <div className="space-y-2.5">
                {FAQ_ITEMS.map((item, idx) => (
                  <div key={idx} className="rounded-2xl border border-[#EFE9DC] overflow-hidden">
                    <button
                      onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                      className="w-full px-4 py-3.5 text-left text-sm font-semibold text-[#174C3C] bg-[#F8F5ED] flex justify-between items-center cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {openFaq === idx && (
                      <div className="px-4 py-3 text-xs text-[#242824]/80 leading-relaxed bg-white">
                        {item.a}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {(section === 'profile' || section === 'consumer-details') && (
            <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6 space-y-4">
              <h1 className="heading-editorial text-2xl text-[#174C3C]">
                {section === 'profile' ? 'My Profile' : 'Electricity Consumer Details'}
              </h1>
              <div className="grid sm:grid-cols-2 gap-4 text-sm">
                <div className="p-4 rounded-2xl bg-[#F8F5ED]">
                  <div className="text-[11px] uppercase font-bold text-[#242824]/55">Full Name</div>
                  <div className="font-bold text-[#174C3C] mt-0.5">{consumer?.name}</div>
                </div>
                <div className="p-4 rounded-2xl bg-[#F8F5ED]">
                  <div className="text-[11px] uppercase font-bold text-[#242824]/55">Consumer / Account ID</div>
                  <div className="font-mono font-bold text-[#174C3C] mt-0.5">{consumer?.consumer_account_id}</div>
                </div>
                <div className="p-4 rounded-2xl bg-[#F8F5ED]">
                  <div className="text-[11px] uppercase font-bold text-[#242824]/55">Registered Mobile</div>
                  <div className="font-semibold mt-0.5">{consumer?.mobile}</div>
                </div>
                <div className="p-4 rounded-2xl bg-[#F8F5ED]">
                  <div className="text-[11px] uppercase font-bold text-[#242824]/55">Email Address</div>
                  <div className="font-semibold mt-0.5">{consumer?.email}</div>
                </div>
                <div className="p-4 rounded-2xl bg-[#F8F5ED]">
                  <div className="text-[11px] uppercase font-bold text-[#242824]/55">Consumer Category</div>
                  <div className="font-semibold mt-0.5">{consumer?.default_consumer_category}</div>
                </div>
                <div className="p-4 rounded-2xl bg-[#F8F5ED]">
                  <div className="text-[11px] uppercase font-bold text-[#242824]/55">Registered Premises Address</div>
                  <div className="font-semibold mt-0.5">{consumer?.default_address || 'Not set'}</div>
                </div>
              </div>
            </div>
          )}

          {section === 'settings' && (
            <div className="bg-white rounded-3xl border border-[#EFE9DC] p-6 space-y-4">
              <h1 className="heading-editorial text-2xl text-[#174C3C]">Account Settings</h1>
              <div className="space-y-3 text-sm">
                <label className="flex items-center justify-between p-4 rounded-2xl bg-[#F8F5ED] cursor-pointer">
                  <span>SMS Status &amp; Resolution Alerts</span>
                  <input
                    type="checkbox"
                    checked={smsAlerts}
                    onChange={(e) => setSmsAlerts(e.target.checked)}
                    className="accent-[#174C3C] w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between p-4 rounded-2xl bg-[#F8F5ED] cursor-pointer">
                  <span>Email Ticket Confirmations &amp; Updates</span>
                  <input
                    type="checkbox"
                    checked={emailAlerts}
                    onChange={(e) => setEmailAlerts(e.target.checked)}
                    className="accent-[#174C3C] w-4 h-4"
                  />
                </label>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
