import React, { useState } from 'react';
import {
  UserCheck,
  ArrowLeft,
  KeyRound,
  ShieldCheck,
  Smartphone,
  Building2,
} from 'lucide-react';
import { apiFetch, setConsumerToken } from '../api';

interface ConsumerAuthProps {
  onAuthenticated: (consumer: any) => void;
  onBackToGateway: () => void;
  onSwitchToProviderAuth: () => void;
}

type Mode = 'login' | 'register' | 'otp' | 'forgot-request' | 'forgot-reset';

export const ConsumerAuth: React.FC<ConsumerAuthProps> = ({
  onAuthenticated,
  onBackToGateway,
  onSwitchToProviderAuth,
}) => {
  const [mode, setMode] = useState<Mode>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Register fields
  const [regName, setRegName] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regAccountId, setRegAccountId] = useState('');
  const [regCategory, setRegCategory] = useState('Domestic');
  const [regAddress, setRegAddress] = useState('');
  const [regPassword, setRegPassword] = useState('');

  // OTP & Forgot Password fields
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [simulatedOtp, setSimulatedOtp] = useState('');
  const [forgotAccountId, setForgotAccountId] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const fillDemoConsumer = (email: string) => {
    setMode('login');
    setIdentifier(email);
    setPassword('Consumer@123');
    setError('');
    setInfo('Demo credentials populated. Click Sign In to receive 2FA OTP.');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/consumer/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      setOtpIdentifier(res.identifier);
      setSimulatedOtp(res.simulated_otp || '');
      setOtpCode('');
      setInfo(res.message);
      setMode('otp');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/consumer/register', {
        method: 'POST',
        body: JSON.stringify({
          name: regName,
          mobile: regMobile,
          email: regEmail,
          consumer_account_id: regAccountId,
          default_consumer_category: regCategory,
          default_address: regAddress,
          password: regPassword,
        }),
      });
      setOtpIdentifier(res.identifier);
      setSimulatedOtp(res.simulated_otp || '');
      setOtpCode('');
      setInfo(res.message);
      setMode('otp');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/consumer/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ identifier: otpIdentifier, otp_code: otpCode }),
      });
      setConsumerToken(res.token);
      onAuthenticated(res.consumer);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setError('');
    try {
      const res = await apiFetch('/api/auth/consumer/resend-otp', {
        method: 'POST',
        body: JSON.stringify({ identifier: otpIdentifier }),
      });
      setSimulatedOtp(res.simulated_otp || '');
      setInfo(res.message);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/consumer/forgot-password/request', {
        method: 'POST',
        body: JSON.stringify({
          identifier,
          consumer_account_id: forgotAccountId,
        }),
      });
      setOtpIdentifier(res.identifier);
      setSimulatedOtp(res.simulated_otp || '');
      setOtpCode('');
      setInfo(res.message);
      setMode('forgot-reset');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/consumer/forgot-password/reset', {
        method: 'POST',
        body: JSON.stringify({
          identifier: otpIdentifier,
          otp_code: otpCode,
          new_password: newPassword,
        }),
      });
      setInfo(res.message);
      setSimulatedOtp('');
      setPassword('');
      setMode('login');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50 to-slate-100 flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-5xl w-full mx-auto flex flex-wrap justify-between items-center gap-3">
        <button
          onClick={onBackToGateway}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-blue-800 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Portal Gateway
        </button>

        <button
          onClick={onSwitchToProviderAuth}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-900 text-amber-300 hover:bg-slate-800 cursor-pointer"
        >
          <Building2 className="w-3.5 h-3.5" />
          Electricity Department Employee? Sign in Here
        </button>
      </div>

      <div className="max-w-md w-full mx-auto my-8 bg-white rounded-2xl border border-blue-100 shadow-lg overflow-hidden">
        <div className="bg-blue-800 text-white px-6 py-5">
          <div className="flex items-center gap-2.5">
            <UserCheck className="w-6 h-6 text-blue-200" />
            <div>
              <span className="text-[11px] uppercase tracking-wider text-blue-200 font-semibold block">
                Electricity Consumer Services
              </span>
              <h1 className="text-lg font-bold">Consumer Account Authentication</h1>
            </div>
          </div>
        </div>

        {/* Login / Register Toggle */}
        {(mode === 'login' || mode === 'register') && (
          <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 text-sm font-semibold">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); setInfo(''); }}
              className={`py-3 text-center cursor-pointer ${
                mode === 'login' ? 'bg-white text-blue-800 border-b-2 border-blue-700' : 'text-slate-500'
              }`}
            >
              Consumer Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); setInfo(''); }}
              className={`py-3 text-center cursor-pointer ${
                mode === 'register' ? 'bg-white text-blue-800 border-b-2 border-blue-700' : 'text-slate-500'
              }`}
            >
              New Registration
            </button>
          </div>
        )}

        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-medium">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-4 p-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-xs font-medium">
              {info}
            </div>
          )}

          {/* Simulated SMS/Email OTP Gateway Helper */}
          {(mode === 'otp' || mode === 'forgot-reset') && simulatedOtp && (
            <div className="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs">
              <div className="flex items-center justify-between font-bold mb-1">
                <span className="inline-flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-amber-700" />
                  Simulated SMS / Email OTP Gateway
                </span>
                <button
                  type="button"
                  onClick={() => setOtpCode(simulatedOtp)}
                  className="underline text-blue-800 font-semibold cursor-pointer"
                >
                  Auto-fill OTP
                </button>
              </div>
              <p>
                Your verification code for <strong>{otpIdentifier}</strong> is:{' '}
                <span className="font-mono text-sm font-extrabold px-2 py-0.5 rounded bg-white border border-amber-300">
                  {simulatedOtp}
                </span>
              </p>
            </div>
          )}

          {mode === 'login' && (
            <>
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Email Address or Mobile Number
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g., ananya@example.com or 9861001122"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-xs font-semibold text-slate-700 uppercase">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => { setMode('forgot-request'); setError(''); setInfo(''); }}
                      className="text-xs text-blue-700 hover:underline font-medium cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm transition disabled:opacity-50 cursor-pointer"
                >
                  {loading ? 'Verifying...' : 'Sign In & Send OTP'}
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-slate-200">
                <p className="text-[11px] font-semibold uppercase text-slate-500 mb-2">
                  Quick Demo Consumer Accounts
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fillDemoConsumer('ananya@example.com')}
                    className="text-xs px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-blue-50 text-slate-700 border border-slate-200 font-medium cursor-pointer"
                  >
                    Ananya (Domestic · CON-884120)
                  </button>
                  <button
                    type="button"
                    onClick={() => fillDemoConsumer('rajesh@example.com')}
                    className="text-xs px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-blue-50 text-slate-700 border border-slate-200 font-medium cursor-pointer"
                  >
                    Rajesh (Commercial · CON-773490)
                  </button>
                </div>
              </div>
            </>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Consumer / Connection Holder Name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Consumer / Account ID
                  </label>
                  <input
                    type="text"
                    required
                    value={regAccountId}
                    onChange={(e) => setRegAccountId(e.target.value)}
                    placeholder="CON-901234"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Consumer Category
                  </label>
                  <select
                    value={regCategory}
                    onChange={(e) => setRegCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Domestic">Domestic</option>
                    <option value="Commercial">Commercial</option>
                    <option value="Industrial">Industrial</option>
                    <option value="Agricultural">Agricultural</option>
                    <option value="Institutional / Essential Services">Institutional</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={regMobile}
                    onChange={(e) => setRegMobile(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Premises Address (Optional)
                </label>
                <input
                  type="text"
                  value={regAddress}
                  onChange={(e) => setRegAddress(e.target.value)}
                  placeholder="House/Plot No., Street, City"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Create Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm transition cursor-pointer"
              >
                {loading ? 'Creating Account...' : 'Register & Verify OTP'}
              </button>
            </form>
          )}

          {mode === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex items-center gap-2 text-blue-900 font-bold text-sm">
                <ShieldCheck className="w-5 h-5 text-blue-700" />
                <span>Two-Step OTP Verification</span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  6-Digit Verification Code
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  className="w-full px-3.5 py-2.5 text-center tracking-[0.35em] font-mono text-lg border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm cursor-pointer"
              >
                {loading ? 'Verifying OTP...' : 'Verify & Access Consumer Portal'}
              </button>
              <div className="flex justify-between text-xs pt-2">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  className="text-blue-700 font-semibold hover:underline cursor-pointer"
                >
                  Resend OTP
                </button>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="text-slate-500 hover:underline cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          )}

          {mode === 'forgot-request' && (
            <form onSubmit={handleForgotRequest} className="space-y-4">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                <KeyRound className="w-4 h-4 text-blue-700" />
                <span>Reset Consumer Password</span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Registered Email or Mobile
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Registered email or mobile"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Consumer / Account ID
                </label>
                <input
                  type="text"
                  required
                  value={forgotAccountId}
                  onChange={(e) => setForgotAccountId(e.target.value)}
                  placeholder="e.g., CON-884120"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm cursor-pointer"
              >
                Send Password Reset OTP
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full text-center text-xs text-slate-500 hover:underline cursor-pointer"
              >
                Cancel and return to Sign In
              </button>
            </form>
          )}

          {mode === 'forgot-reset' && (
            <form onSubmit={handleForgotReset} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  6-Digit Reset OTP
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="Enter OTP"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm cursor-pointer"
              >
                Verify OTP &amp; Save New Password
              </button>
            </form>
          )}
        </div>
      </div>

      <p className="text-center text-xs text-slate-500">
        Consumer accounts are strictly isolated. You can only view and manage complaints linked to your Consumer ID.
      </p>
    </div>
  );
};
