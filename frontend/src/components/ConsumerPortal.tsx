import React, { useCallback, useEffect, useState } from 'react';
import {
  Zap,
  PlusCircle,
  LayoutDashboard,
  Search,
  Bell,
  LogOut,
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
  RefreshCw,
} from 'lucide-react';
import {
  apiFetch,
  formatDateTime,
  getConsumerToken,
  REGULATORY_CATEGORIES,
  setConsumerToken,
} from '../api';
import { LocationPickerMap } from './LocationPickerMap';

interface ConsumerPortalProps {
  consumer: any;
  onLogout: () => void;
  onBackToGateway: () => void;
}

type ConsumerTab = 'dashboard' | 'register' | 'track';

const QUICK_LANDMARKS = [
  { label: 'Saheed Nagar, Bhubaneswar', lat: 20.2906, lng: 85.8453, div: 'Bhubaneswar Central', area: 'Saheed Nagar', rural: 'Urban' },
  { label: 'Patia / Infocity, Bhubaneswar', lat: 20.3489, lng: 85.8165, div: 'Bhubaneswar Central', area: 'Patia', rural: 'Urban' },
  { label: 'Badambadi / Link Road, Cuttack', lat: 20.4625, lng: 85.8830, div: 'Cuttack City', area: 'Badambadi', rural: 'Urban' },
  { label: 'Begunia Feeder, Khordha Rural', lat: 20.1985, lng: 85.5420, div: 'Khordha Rural', area: 'Begunia', rural: 'Rural' },
  { label: 'Grand Road, Puri Coastal', lat: 19.8065, lng: 85.8265, div: 'Puri Coastal', area: 'Grand Road', rural: 'Urban' },
];

export const ConsumerPortal: React.FC<ConsumerPortalProps> = ({
  consumer,
  onLogout,
  onBackToGateway,
}) => {
  const [tab, setTab] = useState<ConsumerTab>('dashboard');
  const [dashData, setDashData] = useState<any>(null);
  const [loadingDash, setLoadingDash] = useState(true);
  const [showNotifs, setShowNotifs] = useState(false);

  // Tracking state
  const [selectedTicketId, setSelectedTicketId] = useState<string>('');
  const [trackingDetail, setTrackingDetail] = useState<any>(null);
  const [loadingTrack, setLoadingTrack] = useState(false);
  const [followupText, setFollowupText] = useState('');
  const [followupFile, setFollowupFile] = useState<File | null>(null);
  const [submittingFollowup, setSubmittingFollowup] = useState(false);

  // Complaint Registration form state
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

  // AI Live Preview state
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

  // Live clock for registration screen
  useEffect(() => {
    const t = setInterval(() => {
      setNowClock(new Date().toLocaleString('en-IN'));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // Reverse geocode helper (Nominatim with graceful offline fallback)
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
      // Offline or blocked; fallback cleanly to coordinate string
    }
    return `Pinned Coordinates (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
  };

  // Automatic Browser Geolocation Detection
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
      () => {
        setGeoStatus('denied');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [isDifferentLocation]);

  // Trigger automatic GPS detection when entering Register New Complaint
  useEffect(() => {
    if (tab === 'register' && geoStatus === 'idle') {
      detectCurrentLocation();
    }
  }, [tab, geoStatus, detectCurrentLocation]);

  // Live debounced AI preview as consumer types complaint description
  useEffect(() => {
    if (tab !== 'register' || description.trim().length < 10) {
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
  }, [description, userSelectedCategory, consumerCategory, tab]);

  // Load tracking detail when selectedTicketId changes on Track tab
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
    if (tab === 'track' && selectedTicketId) {
      loadTrackingDetail(selectedTicketId);
    }
  }, [tab, selectedTicketId, loadTrackingDetail]);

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
      // Fallback: filter local landmarks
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

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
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
      if (attachment) {
        fd.append('attachment', attachment);
      }

      const res = await apiFetch(
        '/api/consumer/complaints',
        { method: 'POST', body: fd },
        'consumer'
      );
      setSubmissionSuccess(res);
      setDescription('');
      setAttachment(null);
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

  const unreadCount =
    dashData?.notifications?.filter((n: any) => !n.is_read).length || 0;

  const markNotifsRead = async () => {
    setShowNotifs(!showNotifs);
    if (unreadCount > 0) {
      await apiFetch('/api/consumer/notifications/read', { method: 'POST' }, 'consumer');
      loadDashboard();
    }
  };

  const tokenQuery = getConsumerToken() ? `?token=${encodeURIComponent(getConsumerToken()!)}` : '';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Consumer Portal Top Navigation */}
      <header className="bg-blue-900 text-white shadow-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToGateway}
              className="w-9 h-9 rounded-lg bg-blue-800 hover:bg-blue-700 flex items-center justify-center cursor-pointer"
              title="Portal Gateway"
            >
              <Zap className="w-5 h-5 text-amber-300" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-base">Consumer Service Portal</span>
                <span className="text-[11px] bg-blue-800 px-2 py-0.5 rounded-full text-blue-200 font-mono">
                  {consumer?.consumer_account_id}
                </span>
              </div>
              <p className="text-xs text-blue-200">
                Welcome, {consumer?.name}
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={() => { setTab('dashboard'); setSubmissionSuccess(null); }}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'dashboard' ? 'bg-white text-blue-900' : 'text-blue-100 hover:bg-blue-800'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Dashboard</span>
            </button>
            <button
              onClick={() => { setTab('register'); setSubmissionSuccess(null); }}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'register' ? 'bg-amber-400 text-slate-950' : 'bg-blue-700 text-white hover:bg-blue-600'
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              <span>Register Complaint</span>
            </button>
            <button
              onClick={() => { setTab('track'); setSubmissionSuccess(null); }}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'track' ? 'bg-white text-blue-900' : 'text-blue-100 hover:bg-blue-800'
              }`}
            >
              <Search className="w-4 h-4" />
              <span>Track Complaints</span>
            </button>

            {/* Notifications Bell */}
            <div className="relative ml-1">
              <button
                onClick={markNotifsRead}
                className="p-2 rounded-lg hover:bg-blue-800 relative cursor-pointer"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
              {showNotifs && (
                <div className="absolute right-0 mt-2 w-80 bg-white text-slate-900 rounded-xl shadow-xl border border-slate-200 p-3 z-50">
                  <div className="font-bold text-xs uppercase text-slate-500 pb-2 border-b border-slate-100">
                    Your Complaint Notifications
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {dashData?.notifications?.length ? (
                      dashData.notifications.map((n: any) => (
                        <div key={n.id} className="py-2 text-xs">
                          <div className="font-bold text-slate-800">{n.title}</div>
                          <div className="text-slate-600 mt-0.5">{n.message}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {formatDateTime(n.created_at)}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="py-4 text-xs text-slate-400 text-center">
                        No notifications yet.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => { setConsumerToken(null); onLogout(); }}
              className="p-2 rounded-lg text-blue-200 hover:bg-blue-800 hover:text-white cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1">
        {/* ========================================================= */}
        {/* VIEW A: CONSUMER DASHBOARD                                */}
        {/* ========================================================= */}
        {tab === 'dashboard' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-wrap justify-between items-center gap-4 shadow-sm">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">
                  Hello, {consumer?.name}
                </h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  Connection ID: <strong className="font-mono">{consumer?.consumer_account_id}</strong> · Category:{' '}
                  <strong>{consumer?.default_consumer_category}</strong>
                </p>
              </div>
              <button
                onClick={() => setTab('register')}
                className="px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-sm inline-flex items-center gap-2 shadow-sm transition cursor-pointer"
              >
                <PlusCircle className="w-5 h-5" />
                <span>Register New Complaint</span>
              </button>
            </div>

            {/* 4 KPI Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="text-xs font-semibold uppercase text-slate-500">
                  Total Submitted
                </div>
                <div className="text-3xl font-extrabold text-slate-900 mt-1">
                  {loadingDash ? '…' : dashData?.stats?.total_submitted ?? 0}
                </div>
                <div className="text-xs text-slate-500 mt-1">All registered tickets</div>
              </div>
              <div className="bg-white rounded-xl border border-amber-200 p-5">
                <div className="text-xs font-semibold uppercase text-amber-700">
                  Pending Action
                </div>
                <div className="text-3xl font-extrabold text-amber-600 mt-1">
                  {loadingDash ? '…' : dashData?.stats?.pending_count ?? 0}
                </div>
                <div className="text-xs text-slate-500 mt-1">Awaiting field investigation</div>
              </div>
              <div className="bg-white rounded-xl border border-blue-200 p-5">
                <div className="text-xs font-semibold uppercase text-blue-700">
                  Being Processed
                </div>
                <div className="text-3xl font-extrabold text-blue-700 mt-1">
                  {loadingDash ? '…' : dashData?.stats?.processing_count ?? 0}
                </div>
                <div className="text-xs text-slate-500 mt-1">Under investigation / crew dispatched</div>
              </div>
              <div className="bg-white rounded-xl border border-emerald-200 p-5">
                <div className="text-xs font-semibold uppercase text-emerald-700">
                  Resolved
                </div>
                <div className="text-3xl font-extrabold text-emerald-600 mt-1">
                  {loadingDash ? '…' : dashData?.stats?.resolved_count ?? 0}
                </div>
                <div className="text-xs text-slate-500 mt-1">Completed &amp; verified</div>
              </div>
            </div>

            {/* My Complaints & Recent Updates */}
            <div className="grid lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-base font-bold text-slate-900">
                    Your Registered Complaints
                  </h2>
                  <button
                    onClick={loadDashboard}
                    className="text-xs text-blue-700 font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Refresh
                  </button>
                </div>

                {!dashData?.complaints?.length ? (
                  <div className="py-10 text-center text-sm text-slate-500">
                    You have not submitted any complaints yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 uppercase">
                          <th className="py-2.5 pr-3">Ticket ID</th>
                          <th className="py-2.5 pr-3">Category</th>
                          <th className="py-2.5 pr-3">Problem Location</th>
                          <th className="py-2.5 pr-3">Status</th>
                          <th className="py-2.5">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {dashData.complaints.map((c: any) => (
                          <tr key={c.ticket_id} className="hover:bg-slate-50">
                            <td className="py-3 pr-3 font-mono font-bold text-slate-900">
                              {c.ticket_id}
                              {c.is_safety_critical ? (
                                <span className="ml-1.5 px-1.5 py-0.5 text-[10px] rounded bg-red-100 text-red-800 font-sans font-bold">
                                  SAFETY
                                </span>
                              ) : null}
                            </td>
                            <td className="py-3 pr-3 font-medium text-slate-800">
                              {c.final_category}
                            </td>
                            <td className="py-3 pr-3 text-slate-600 max-w-[200px] truncate">
                              {c.problem_address}
                            </td>
                            <td className="py-3 pr-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                  c.current_status === 'Resolved'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-blue-50 text-blue-800'
                                }`}
                              >
                                {c.current_status}
                              </span>
                            </td>
                            <td className="py-3">
                              <button
                                onClick={() => {
                                  setSelectedTicketId(c.ticket_id);
                                  setTab('track');
                                }}
                                className="text-blue-700 font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
                              >
                                Track <ArrowRight className="w-3 h-3" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Recent Updates Feed */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <h2 className="text-base font-bold text-slate-900 mb-4">
                  Recent Activity Updates
                </h2>
                <div className="space-y-3 max-h-96 overflow-y-auto">
                  {dashData?.recent_updates?.length ? (
                    dashData.recent_updates.map((u: any) => (
                      <div
                        key={u.id}
                        onClick={() => {
                          setSelectedTicketId(u.ticket_id);
                          setTab('track');
                        }}
                        className="p-3 rounded-xl bg-slate-50 hover:bg-blue-50/50 border border-slate-200/80 cursor-pointer transition"
                      >
                        <div className="flex justify-between items-center text-[11px] mb-1">
                          <span className="font-mono font-bold text-blue-800">
                            {u.ticket_id}
                          </span>
                          <span className="text-slate-400">
                            {formatDateTime(u.created_at)}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-slate-800">
                          {u.action_title}
                        </div>
                        {u.remarks && (
                          <div className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                            {u.remarks}
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400">No recent updates.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* VIEW B: REGISTER NEW COMPLAINT                            */}
        {/* ========================================================= */}
        {tab === 'register' && (
          <div className="max-w-5xl mx-auto">
            {submissionSuccess ? (
              <div className="bg-white rounded-2xl border-2 border-emerald-300 shadow-md p-7 space-y-5">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                      Complaint Registered Successfully
                    </span>
                    <h2 className="text-2xl font-extrabold text-slate-900">
                      Ticket ID: {submissionSuccess.ticket_id}
                    </h2>
                    <p className="text-sm text-slate-600 mt-0.5">
                      Your complaint has been logged, classified, and routed to the responsible department queue.
                    </p>
                  </div>
                </div>

                {submissionSuccess.is_safety_critical && (
                  <div className="p-4 rounded-xl bg-red-50 border border-red-300 text-red-900 text-xs flex items-start gap-2.5">
                    <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block font-bold text-sm">
                        CRITICAL ELECTRICAL SAFETY ESCALATION ACTIVE
                      </strong>
                      Your report indicates a life-safety hazard ({submissionSuccess.safety_hazards?.join(', ')}). It has been escalated to top emergency priority for immediate human officer &amp; field crew response. Please stay clear of fallen wires or sparking equipment.
                    </div>
                  </div>
                )}

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] uppercase font-semibold text-slate-500">
                      Classified Category
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-1">
                      {submissionSuccess.final_category}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Priority: <strong>{submissionSuccess.priority}</strong>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] uppercase font-semibold text-slate-500">
                      Assigned Electricity Office
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-1">
                      {submissionSuccess.assigned_office?.name || 'Division Triage Desk'}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Status: <strong>{submissionSuccess.current_status}</strong>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-blue-50 border border-blue-200">
                    <div className="text-[11px] uppercase font-semibold text-blue-700">
                      Estimated Resolution Time
                    </div>
                    <div className="text-lg font-extrabold text-blue-900 mt-1">
                      ~{submissionSuccess.predicted_resolution_hours} hours
                    </div>
                    <div className="text-[11px] text-blue-800 mt-0.5">
                      By {formatDateTime(submissionSuccess.predicted_resolution_at)}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
                    <div className="text-[11px] uppercase font-semibold text-amber-800">
                      Official Regulatory Deadline
                    </div>
                    <div className="text-lg font-extrabold text-amber-950 mt-1">
                      {submissionSuccess.official_sla_hours} hours (Max SLA)
                    </div>
                    <div className="text-[11px] text-amber-900 mt-0.5">
                      Due {formatDateTime(submissionSuccess.official_deadline_at)}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-200">
                  <strong>Estimate Transparency Note:</strong> {submissionSuccess.estimate_basis}. Routing basis: {submissionSuccess.routing_reason}
                </div>

                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    onClick={() => {
                      setSelectedTicketId(submissionSuccess.ticket_id);
                      setSubmissionSuccess(null);
                      setTab('track');
                    }}
                    className="px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>Track Complaint Progress</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setSubmissionSuccess(null)}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-100 cursor-pointer"
                  >
                    Register Another Complaint
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmitComplaint}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-7"
              >
                <div className="flex flex-wrap justify-between items-start gap-3 pb-4 border-b border-slate-200">
                  <div>
                    <h1 className="text-xl font-extrabold text-slate-900">
                      Register New Electricity Complaint
                    </h1>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Date, time, and location are captured automatically. You may also report an electrical problem at a different address or pin it on the map.
                    </p>
                  </div>
                  <div className="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-mono text-slate-700 inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-700" />
                    <span>Auto-Timestamp: {nowClock}</span>
                  </div>
                </div>

                {submitError && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
                    {submitError}
                  </div>
                )}

                {/* 1. Consumer Information */}
                <section>
                  <h2 className="text-sm font-bold uppercase tracking-wider text-blue-900 mb-3">
                    1. Consumer Account Information
                  </h2>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Consumer Name
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={consumer?.name || ''}
                        className="w-full px-3 py-2 text-sm bg-slate-100 border border-slate-200 rounded-lg text-slate-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Consumer / Connection ID
                      </label>
                      <input
                        type="text"
                        required
                        value={accId}
                        onChange={(e) => setAccId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Registered Mobile
                      </label>
                      <input
                        type="tel"
                        required
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </section>

                {/* 2. Complaint Details & Live AI Classification */}
                <section className="pt-2 border-t border-slate-100">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-blue-900 mb-3">
                    2. Complaint Details &amp; AI Classification
                  </h2>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Detailed Complaint Description *
                      </label>
                      <textarea
                        rows={4}
                        required
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Describe the electricity issue clearly (e.g., No power supply in our lane since 6 PM after transformer sound, or wrong provisional reading in monthly bill, or fallen wire sparking on road)..."
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    {/* Live AI Classification & Safety Risk Preview Banner */}
                    {aiPreview && (
                      <div
                        className={`p-3.5 rounded-xl border text-xs ${
                          aiPreview.is_safety_critical
                            ? 'bg-red-50 border-red-300 text-red-950'
                            : 'bg-blue-50/70 border-blue-200 text-slate-800'
                        }`}
                      >
                        <div className="flex flex-wrap justify-between items-center gap-2">
                          <div className="inline-flex items-center gap-1.5 font-bold">
                            {aiPreview.is_safety_critical ? (
                              <ShieldAlert className="w-4 h-4 text-red-600" />
                            ) : (
                              <Sparkles className="w-4 h-4 text-blue-700" />
                            )}
                            <span>
                              AI Suggested Category: {aiPreview.predicted_category} (
                              {(aiPreview.confidence_score * 100).toFixed(0)}% confidence)
                            </span>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                              aiPreview.is_safety_critical
                                ? 'bg-red-600 text-white'
                                : 'bg-blue-800 text-white'
                            }`}
                          >
                            System Priority: {aiPreview.determined_priority}
                          </span>
                        </div>
                        {aiPreview.is_safety_critical && (
                          <p className="mt-1.5 font-semibold text-red-800">
                            Life-Safety Hazard Detected ({aiPreview.safety_hazards?.join(', ')}) — Will be escalated immediately to emergency priority!
                          </p>
                        )}
                      </div>
                    )}

                    <div className="grid sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Complaint Category
                        </label>
                        <select
                          value={userSelectedCategory}
                          onChange={(e) => setUserSelectedCategory(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="AUTO">
                            ✨ AI Automatic Classification (Recommended)
                          </option>
                          {REGULATORY_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Consumer Category
                        </label>
                        <select
                          value={consumerCategory}
                          onChange={(e) => setConsumerCategory(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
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

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Supporting Photo / Bill Copy (Optional)
                        </label>
                        <input
                          type="file"
                          accept=".png,.jpg,.jpeg,.webp,.pdf"
                          onChange={(e) => setAttachment(e.target.files?.[0] || null)}
                          className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-slate-100 file:text-slate-700 file:font-semibold"
                        />
                      </div>
                    </div>
                  </div>
                </section>

                {/* 3. Automatic Geolocation & Dual-Location Selection */}
                <section className="pt-2 border-t border-slate-100 space-y-4">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <h2 className="text-sm font-bold uppercase tracking-wider text-blue-900">
                        3. Location Detection &amp; Exact Problem Location
                      </h2>
                      <p className="text-xs text-slate-500">
                        Field technicians are dispatched to the <strong>Actual Problem Location</strong>, even if you are reporting from elsewhere.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={detectCurrentLocation}
                      className="px-3 py-1.5 rounded-lg border border-blue-300 bg-blue-50 text-blue-800 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-blue-100 cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>
                        {geoStatus === 'detecting'
                          ? 'Detecting GPS...'
                          : 'Detect My Current GPS Location'}
                      </span>
                    </button>
                  </div>

                  {geoStatus === 'denied' && (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        Browser geolocation permission was not granted or unavailable. You can still submit seamlessly by entering the address manually or pinning the location on the map below.
                      </span>
                    </div>
                  )}

                  {/* Explicit Dual-Location Question */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-sm font-bold text-slate-900 mb-2.5">
                      Is the complaint location different from your current location?
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggleDifferentLocation(false)}
                        className={`p-3 rounded-xl border text-left text-xs transition cursor-pointer ${
                          !isDifferentLocation
                            ? 'bg-blue-50 border-blue-600 ring-1 ring-blue-600'
                            : 'bg-white border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="font-bold text-slate-900">
                          No — The problem is at my current location
                        </div>
                        <div className="text-slate-600 mt-0.5">
                          Use my detected/edited current location as the fault address.
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleDifferentLocation(true)}
                        className={`p-3 rounded-xl border text-left text-xs transition cursor-pointer ${
                          isDifferentLocation
                            ? 'bg-amber-50 border-amber-600 ring-1 ring-amber-600'
                            : 'bg-white border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="font-bold text-slate-900">
                          Yes — Report a problem at a different location
                        </div>
                        <div className="text-slate-600 mt-0.5">
                          Search, enter a separate address, or drop a pin where the electrical fault exists.
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Side-by-Side Distinction Cards */}
                  <div className="grid md:grid-cols-2 gap-4">
                    {/* Card 1: Consumer's Current Physical Location */}
                    <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/40 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-blue-900 mb-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
                        <span>Your Current Physical Location (Reporter)</span>
                      </div>
                      {currLat !== null && currLng !== null ? (
                        <>
                          <p className="text-slate-700 line-clamp-2">{currAddress}</p>
                          <p className="font-mono text-[11px] text-slate-500 mt-1">
                            GPS: {currLat.toFixed(5)}, {currLng.toFixed(5)}
                          </p>
                        </>
                      ) : (
                        <p className="text-slate-500 italic">
                          GPS not active (manual fault entry enabled).
                        </p>
                      )}
                    </div>

                    {/* Card 2: Actual Electricity Problem Location */}
                    <div className="p-3.5 rounded-xl border-2 border-red-300 bg-red-50/40 text-xs">
                      <div className="flex items-center justify-between font-bold text-red-900 mb-1">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" />
                          <span>Actual Electricity Problem Location (Dispatched)</span>
                        </span>
                        {isDifferentLocation && (
                          <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-950 text-[10px]">
                            REMOTE REPORT
                          </span>
                        )}
                      </div>
                      <p className="text-slate-800 font-medium line-clamp-2">
                        {probAddress || 'Enter address or click on the map below'}
                      </p>
                      <p className="font-mono text-[11px] text-slate-600 mt-1">
                        Fault Pin: {probLat.toFixed(5)}, {probLng.toFixed(5)} · {probDivision}
                      </p>
                    </div>
                  </div>

                  {/* Alternative / Search Location Bar & Quick Landmarks */}
                  <div className="space-y-2.5">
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
                        placeholder="Search street, locality, landmark, or village to move the Fault Pin..."
                        className="flex-1 min-w-[220px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={handleSearchLocation}
                        disabled={searchingLoc}
                        className="px-4 py-2 rounded-lg bg-slate-800 text-white text-xs font-bold hover:bg-slate-700 cursor-pointer"
                      >
                        {searchingLoc ? 'Searching...' : 'Search Map'}
                      </button>
                    </div>

                    {searchResults.length > 0 && (
                      <div className="bg-white border border-slate-300 rounded-xl divide-y divide-slate-100 shadow-sm max-h-40 overflow-y-auto text-xs">
                        {searchResults.map((item, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              const lat = Number(parseFloat(item.lat).toFixed(6));
                              const lng = Number(parseFloat(item.lon).toFixed(6));
                              setProbLat(lat);
                              setProbLng(lng);
                              setProbAddress(item.display_name);
                              setSearchResults([]);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-blue-50 flex items-center gap-2 cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5 text-red-600 shrink-0" />
                            <span className="truncate">{item.display_name}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Quick Service Area Pills */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="text-slate-500 font-semibold mr-1">
                        Quick Pin Landmarks:
                      </span>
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
                          className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium border border-slate-200 cursor-pointer"
                        >
                          {lm.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Interactive Leaflet Map */}
                  <LocationPickerMap
                    currLat={currLat}
                    currLng={currLng}
                    probLat={probLat}
                    probLng={probLng}
                    isDifferentLocation={isDifferentLocation}
                    onSelectProblemCoords={handleMapPinChange}
                  />

                  {/* Editable Problem Address, Area & Division Fields */}
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Exact Complaint / Problem Address * (Editable)
                      </label>
                      <input
                        type="text"
                        required
                        value={probAddress}
                        onChange={(e) => setProbAddress(e.target.value)}
                        placeholder="Plot / Pole No., Landmark, Street Name"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Service Division
                      </label>
                      <select
                        value={probDivision}
                        onChange={(e) => setProbDivision(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Bhubaneswar Central">Bhubaneswar Central</option>
                        <option value="Cuttack City">Cuttack City</option>
                        <option value="Khordha Rural">Khordha Rural</option>
                        <option value="Puri Coastal">Puri Coastal</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Feeder Segment
                      </label>
                      <select
                        value={segmentRuralUrban}
                        onChange={(e) => setSegmentRuralUrban(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Urban">Urban Feeder</option>
                        <option value="Rural">Rural Feeder</option>
                      </select>
                    </div>
                  </div>
                </section>

                <div className="pt-4 border-t border-slate-200 flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingComplaint}
                    className="px-7 py-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-sm shadow-sm transition disabled:opacity-50 cursor-pointer"
                  >
                    {submittingComplaint ? 'Registering & Routing...' : 'Submit Electricity Complaint'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* VIEW C: DEDICATED COMPLAINT TRACKING PAGE                 */}
        {/* ========================================================= */}
        {tab === 'track' && (
          <div className="grid lg:grid-cols-4 gap-6">
            {/* Ticket Selector Sidebar */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 h-fit">
              <h2 className="text-sm font-bold uppercase text-slate-500 mb-3">
                Your Complaints
              </h2>
              {!dashData?.complaints?.length ? (
                <p className="text-xs text-slate-400">No complaints registered yet.</p>
              ) : (
                <div className="space-y-2">
                  {dashData.complaints.map((c: any) => (
                    <button
                      key={c.ticket_id}
                      onClick={() => setSelectedTicketId(c.ticket_id)}
                      className={`w-full text-left p-3 rounded-xl border text-xs transition cursor-pointer ${
                        selectedTicketId === c.ticket_id
                          ? 'bg-blue-50 border-blue-600'
                          : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex justify-between items-center font-mono font-bold text-slate-900">
                        <span>{c.ticket_id}</span>
                        <span
                          className={`font-sans text-[10px] px-1.5 py-0.5 rounded ${
                            c.current_status === 'Resolved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {c.current_status}
                        </span>
                      </div>
                      <div className="font-semibold text-slate-700 mt-1 truncate">
                        {c.final_category}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {c.problem_address}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Detailed Visual Progress Tracker & Timeline */}
            <div className="lg:col-span-3 space-y-6">
              {loadingTrack ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                  Loading tracking details...
                </div>
              ) : !trackingDetail?.complaint ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                  Select a complaint from the left to view live progress and timeline.
                </div>
              ) : (
                (() => {
                  const c = trackingDetail.complaint;
                  const stages: string[] = trackingDetail.stages || [];
                  const currentIdx = Math.max(0, stages.indexOf(c.current_status));

                  return (
                    <>
                      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6">
                        <div className="flex flex-wrap justify-between items-start gap-3 pb-4 border-b border-slate-200">
                          <div>
                            <div className="flex items-center gap-2">
                              <h1 className="text-2xl font-extrabold font-mono text-slate-900">
                                {c.ticket_id}
                              </h1>
                              {c.is_safety_critical ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-red-600 text-white text-xs font-bold">
                                  CRITICAL SAFETY PRIORITY
                                </span>
                              ) : null}
                            </div>
                            <p className="text-sm font-semibold text-blue-800 mt-0.5">
                              {c.final_category} · {c.consumer_category}
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="inline-block px-3 py-1 rounded-full bg-blue-100 text-blue-900 font-bold text-xs">
                              {c.current_status}
                            </span>
                            <div className="text-xs text-slate-500 mt-1">
                              Registered: {formatDateTime(c.registered_at)}
                            </div>
                          </div>
                        </div>

                        {/* 6-Stage Visual Progress Tracker */}
                        <div>
                          <div className="text-xs font-bold uppercase text-slate-500 mb-3">
                            Resolution Lifecycle Progress
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                            {stages.map((st, idx) => {
                              const done =
                                c.current_status === 'Resolved' || idx <= currentIdx;
                              const isCurrent = c.current_status === st;
                              return (
                                <div
                                  key={st}
                                  className={`p-2.5 rounded-xl border text-center text-xs ${
                                    isCurrent
                                      ? 'bg-blue-700 text-white border-blue-700 font-bold shadow-sm'
                                      : done
                                      ? 'bg-emerald-50 text-emerald-900 border-emerald-300 font-semibold'
                                      : 'bg-slate-50 text-slate-400 border-slate-200'
                                  }`}
                                >
                                  <div className="text-[10px] opacity-80 mb-0.5">
                                    Step {idx + 1}
                                  </div>
                                  <div className="leading-tight">{st}</div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Key Metadata Cards (Separating Estimated Time vs Official Regulatory Deadline) */}
                        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                            <div className="text-slate-500 uppercase font-semibold text-[11px] flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-red-600" />
                              Problem Location
                            </div>
                            <div className="font-bold text-slate-900 mt-1">
                              {c.problem_address}
                            </div>
                            <div className="text-slate-500 mt-1 font-mono text-[11px]">
                              {Number(c.problem_lat).toFixed(4)}, {Number(c.problem_lng).toFixed(4)} ({c.problem_division})
                            </div>
                            {c.is_different_location ? (
                              <span className="inline-block mt-1.5 px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-semibold">
                                Reported remotely from another location
                              </span>
                            ) : null}
                          </div>

                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                            <div className="text-slate-500 uppercase font-semibold text-[11px] flex items-center gap-1">
                              <Building2 className="w-3.5 h-3.5 text-blue-700" />
                              Assigned Office &amp; Crew
                            </div>
                            <div className="font-bold text-slate-900 mt-1">
                              {c.assigned_office_name || 'Pending Office Assignment'}
                            </div>
                            <div className="text-slate-600 mt-1">
                              Officer: <strong>{c.assigned_officer_name || 'Duty Queue'}</strong>
                            </div>
                            <div className="text-slate-600">
                              Technician: <strong>{c.assigned_technician_name || 'Awaiting Dispatch'}</strong>
                            </div>
                          </div>

                          <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200">
                            <div className="text-blue-800 uppercase font-semibold text-[11px]">
                              Timelines (Estimated vs. Official SLA)
                            </div>
                            <div className="mt-1 text-slate-800">
                              Est. Resolution:{' '}
                              <strong>~{c.predicted_resolution_hours}h</strong> ({formatDateTime(c.predicted_resolution_at)})
                            </div>
                            <div className="mt-1 text-amber-900">
                              Official Regulatory Deadline:{' '}
                              <strong>{c.official_sla_hours}h</strong> ({formatDateTime(c.official_deadline_at)})
                            </div>
                          </div>
                        </div>

                        {/* Original Description & Final Resolution Summary */}
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm">
                          <div className="text-xs font-bold uppercase text-slate-500 mb-1">
                            Complaint Description
                          </div>
                          <p className="text-slate-800">{c.description}</p>
                        </div>

                        {c.current_status === 'Resolved' && c.resolution_summary && (
                          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-sm text-emerald-950">
                            <div className="text-xs font-bold uppercase text-emerald-800 mb-1">
                              Final Resolution Summary ({formatDateTime(c.resolved_at)})
                            </div>
                            <p className="font-medium">{c.resolution_summary}</p>
                            {c.actions_taken && (
                              <p className="text-xs text-emerald-800 mt-1">
                                Actions Taken: {c.actions_taken}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Timestamped History & Submit Additional Info */}
                      <div className="grid md:grid-cols-5 gap-6">
                        <div className="md:col-span-3 bg-white rounded-2xl border border-slate-200 p-5">
                          <h3 className="text-sm font-bold uppercase text-slate-700 mb-4">
                            Timestamped Complaint Activity History
                          </h3>
                          <div className="space-y-4">
                            {trackingDetail.history?.map((h: any) => (
                              <div
                                key={h.id}
                                className="relative pl-5 border-l-2 border-blue-200 pb-1"
                              >
                                <span className="w-2.5 h-2.5 rounded-full bg-blue-600 absolute -left-[6px] top-1" />
                                <div className="flex flex-wrap justify-between text-[11px] text-slate-500">
                                  <span className="font-semibold text-blue-800">
                                    {h.actor_type} · {h.actor_name}
                                  </span>
                                  <span>{formatDateTime(h.created_at)}</span>
                                </div>
                                <div className="text-xs font-bold text-slate-900 mt-0.5">
                                  {h.action_title}
                                </div>
                                {h.remarks && (
                                  <p className="text-xs text-slate-600 mt-0.5">
                                    {h.remarks}
                                  </p>
                                )}
                                {h.attachment_path && (
                                  <a
                                    href={`/api/uploads/${h.attachment_path}${tokenQuery}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 mt-1 text-xs text-blue-700 font-semibold hover:underline"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>View Attachment ({h.attachment_name || 'file'})</span>
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Add Follow-up Details or Image */}
                        <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 h-fit">
                          <h3 className="text-sm font-bold uppercase text-slate-700 mb-2">
                            Submit Additional Info / Photo
                          </h3>
                          <p className="text-xs text-slate-500 mb-3">
                            Share updated pole numbers, landmarks, or photographs for the assigned field crew.
                          </p>
                          <form onSubmit={handleFollowupSubmit} className="space-y-3">
                            <textarea
                              rows={3}
                              value={followupText}
                              onChange={(e) => setFollowupText(e.target.value)}
                              placeholder="Add supplementary details or status inquiry..."
                              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                            />
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Attach Image / Document
                              </label>
                              <input
                                type="file"
                                accept=".png,.jpg,.jpeg,.webp,.pdf"
                                onChange={(e) => setFollowupFile(e.target.files?.[0] || null)}
                                className="w-full text-xs file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:bg-blue-50 file:text-blue-800 file:font-semibold"
                              />
                            </div>
                            <button
                              type="submit"
                              disabled={submittingFollowup}
                              className="w-full py-2 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>
                                {submittingFollowup ? 'Uploading...' : 'Send Update to Department'}
                              </span>
                            </button>
                          </form>
                        </div>
                      </div>
                    </>
                  );
                })()
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
