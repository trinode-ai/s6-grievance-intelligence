import React, { useState } from 'react';
import { Building2, Shield, ArrowLeft, UserCheck, Lock } from 'lucide-react';
import { apiFetch, setProviderToken } from '../api';

interface ProviderAuthProps {
  onAuthenticated: (employee: any) => void;
  onBackToGateway: () => void;
  onSwitchToConsumerAuth: () => void;
}

export const ProviderAuth: React.FC<ProviderAuthProps> = ({
  onAuthenticated,
  onBackToGateway,
  onSwitchToConsumerAuth,
}) => {
  const [employeeId, setEmployeeId] = useState('');
  const [officialEmail, setOfficialEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fillDemoRole = (id: string, email: string, pw: string) => {
    setEmployeeId(id);
    setOfficialEmail(email);
    setPassword(pw);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/provider/login', {
        method: 'POST',
        body: JSON.stringify({
          employee_id: employeeId,
          official_email: officialEmail,
          password,
        }),
      });
      setProviderToken(res.token);
      onAuthenticated(res.employee);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-5xl w-full mx-auto flex flex-wrap justify-between items-center gap-3">
        <button
          onClick={onBackToGateway}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-300 hover:text-amber-400 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Portal Gateway
        </button>

        <button
          onClick={onSwitchToConsumerAuth}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-blue-700 text-white hover:bg-blue-600 cursor-pointer"
        >
          <UserCheck className="w-3.5 h-3.5" />
          Electricity Consumer? Go to Citizen Portal
        </button>
      </div>

      <div className="max-w-md w-full mx-auto my-8 bg-slate-900 rounded-2xl border border-slate-800 shadow-2xl overflow-hidden">
        <div className="bg-slate-800/90 border-b border-slate-700 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-wider text-amber-400 font-bold block">
                Authorized DISCOM Operations Only
              </span>
              <h1 className="text-lg font-bold text-white">
                Electricity Provider Portal Login
              </h1>
            </div>
          </div>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-950/70 border border-red-700 text-red-200 text-xs font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                Department Employee ID
              </label>
              <input
                type="text"
                required
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                placeholder="e.g., EMP-ADM-001 or EMP-OFF-101"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                Official Department Email
              </label>
              <input
                type="email"
                required
                value={officialEmail}
                onChange={(e) => setOfficialEmail(e.target.value)}
                placeholder="name@discom.gov.in"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter department password"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>{loading ? 'Authenticating...' : 'Sign In to Department Console'}</span>
            </button>
          </form>

          {/* Role-Based Quick Demo Helpers */}
          <div className="mt-6 pt-5 border-t border-slate-800">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-400 mb-2.5">
              <Shield className="w-3.5 h-3.5 text-amber-400" />
              <span>RBAC Demo Credentials (Click to Populate)</span>
            </div>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => fillDemoRole('EMP-ADM-001', 'admin@discom.gov.in', 'Admin@123')}
                className="text-left text-xs px-3 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700 flex justify-between items-center cursor-pointer"
              >
                <span>
                  <strong className="text-amber-300">Administrator</strong> · Dr. Satyabrata Das
                </span>
                <span className="font-mono text-[11px] text-slate-400">EMP-ADM-001</span>
              </button>
              <button
                type="button"
                onClick={() => fillDemoRole('EMP-OFF-101', 'officer.bbsr@discom.gov.in', 'Officer@123')}
                className="text-left text-xs px-3 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700 flex justify-between items-center cursor-pointer"
              >
                <span>
                  <strong className="text-sky-300">Complaint Officer</strong> · Bhubaneswar Div
                </span>
                <span className="font-mono text-[11px] text-slate-400">EMP-OFF-101</span>
              </button>
              <button
                type="button"
                onClick={() => fillDemoRole('EMP-TEC-201', 'tech.ramesh@discom.gov.in', 'Tech@123')}
                className="text-left text-xs px-3 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700 flex justify-between items-center cursor-pointer"
              >
                <span>
                  <strong className="text-emerald-300">Field Technician</strong> · Ramesh Behera
                </span>
                <span className="font-mono text-[11px] text-slate-400">EMP-TEC-201</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <p className="text-center text-xs text-slate-500">
        Role-based authorization enforced · All classification overrides, assignments, and status updates are audit-logged.
      </p>
    </div>
  );
};
