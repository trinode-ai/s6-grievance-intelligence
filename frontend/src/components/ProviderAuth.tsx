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
    <div className="min-h-screen bg-[#242824] text-[#F8F5ED] flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-5xl w-full mx-auto flex flex-wrap justify-between items-center gap-3">
        <button
          onClick={onBackToGateway}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#DCE8DA] hover:text-[#D6AD60] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </button>

        <button
          onClick={onSwitchToConsumerAuth}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl bg-[#174C3C] text-[#F8F5ED] hover:bg-[#239B75] transition cursor-pointer"
        >
          <UserCheck className="w-3.5 h-3.5" />
          Electricity Consumer? Go to Citizen Login
        </button>
      </div>

      <div className="max-w-md w-full mx-auto my-8 bg-[#1D211D] rounded-3xl border border-[#353C35] shadow-2xl overflow-hidden animate-fade-up">
        <div className="bg-[#174C3C] px-6 py-6 border-b border-[#239B75]/30">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#D6AD60]/20 border border-[#D6AD60]/40 text-[#D6AD60] flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-[0.14em] text-[#D6AD60] font-bold block">
                Authorized Electricity Department Only
              </span>
              <h1 className="heading-editorial text-2xl text-[#F8F5ED]">
                Provider Operations Login
              </h1>
            </div>
          </div>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-[#783D4B]/30 border border-[#783D4B] text-[#F8F5ED] text-xs font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#DCE8DA]/80 uppercase mb-1">
                Department Employee ID
              </label>
              <input
                type="text"
                required
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                placeholder="e.g., EMP-ADM-001 or EMP-OFF-101"
                className="w-full px-3.5 py-2.5 text-sm bg-[#242824] border border-[#3B443B] rounded-xl text-[#F8F5ED] focus:outline-none focus:ring-2 focus:ring-[#D6AD60]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#DCE8DA]/80 uppercase mb-1">
                Official Department Email
              </label>
              <input
                type="email"
                required
                value={officialEmail}
                onChange={(e) => setOfficialEmail(e.target.value)}
                placeholder="name@discom.gov.in"
                className="w-full px-3.5 py-2.5 text-sm bg-[#242824] border border-[#3B443B] rounded-xl text-[#F8F5ED] focus:outline-none focus:ring-2 focus:ring-[#D6AD60]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#DCE8DA]/80 uppercase mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter department password"
                className="w-full px-3.5 py-2.5 text-sm bg-[#242824] border border-[#3B443B] rounded-xl text-[#F8F5ED] focus:outline-none focus:ring-2 focus:ring-[#D6AD60]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-[#D6AD60] hover:bg-[#C96F50] hover:text-white text-[#242824] font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>{loading ? 'Authenticating...' : 'Sign In to Department Portal'}</span>
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#353C35]">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[#DCE8DA]/70 mb-2.5">
              <Shield className="w-3.5 h-3.5 text-[#D6AD60]" />
              <span>RBAC Demo Credentials (Click to Populate)</span>
            </div>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => fillDemoRole('EMP-ADM-001', 'admin@discom.gov.in', 'Admin@123')}
                className="text-left text-xs px-3.5 py-2.5 rounded-xl bg-[#242824] hover:bg-[#174C3C]/60 border border-[#3B443B] flex justify-between items-center transition cursor-pointer"
              >
                <span>
                  <strong className="text-[#D6AD60]">Administrator</strong> · Dr. Satyabrata Das
                </span>
                <span className="font-mono text-[11px] text-[#DCE8DA]/60">EMP-ADM-001</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  fillDemoRole('EMP-OFF-101', 'officer.bbsr@discom.gov.in', 'Officer@123')
                }
                className="text-left text-xs px-3.5 py-2.5 rounded-xl bg-[#242824] hover:bg-[#174C3C]/60 border border-[#3B443B] flex justify-between items-center transition cursor-pointer"
              >
                <span>
                  <strong className="text-[#239B75]">Complaint Officer</strong> · Bhubaneswar Div
                </span>
                <span className="font-mono text-[11px] text-[#DCE8DA]/60">EMP-OFF-101</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  fillDemoRole('EMP-TEC-201', 'tech.ramesh@discom.gov.in', 'Tech@123')
                }
                className="text-left text-xs px-3.5 py-2.5 rounded-xl bg-[#242824] hover:bg-[#174C3C]/60 border border-[#3B443B] flex justify-between items-center transition cursor-pointer"
              >
                <span>
                  <strong className="text-[#C96F50]">Field Technician</strong> · Ramesh Behera
                </span>
                <span className="font-mono text-[11px] text-[#DCE8DA]/60">EMP-TEC-201</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <p className="text-center text-xs text-[#DCE8DA]/50">
        Role-based access control enforced · All overrides, assignments, and resolutions are audit-logged.
      </p>
    </div>
  );
};
