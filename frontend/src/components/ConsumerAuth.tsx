import React, { useState } from 'react';
import {
  UserCheck,
  ArrowLeft,
  KeyRound,
  ShieldCheck,
  Smartphone,
  Building2,
  Zap,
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
    setInfo('Demo credentials populated. Click Sign In to receive your 2-step OTP.');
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
    <div className="min-h-screen bg-[#F8F5ED] text-[#242824] flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-5xl w-full mx-auto flex flex-wrap justify-between items-center gap-3">
        <button
          onClick={onBackToGateway}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#174C3C] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </button>

        <button
          onClick={onSwitchToProviderAuth}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl bg-[#242824] text-[#D6AD60] hover:bg-[#174C3C] transition cursor-pointer"
        >
          <Building2 className="w-3.5 h-3.5" />
          Electricity Department Personnel? Sign In Here
        </button>
      </div>

      <div className="max-w-md w-full mx-auto my-8 bg-white rounded-3xl border border-[#EFE9DC] shadow-xl overflow-hidden animate-fade-up">
        <div className="bg-[#174C3C] text-[#F8F5ED] px-6 py-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#239B75]/30 border border-[#D6AD60]/40 flex items-center justify-center">
              <Zap className="w-5 h-5 text-[#D6AD60]" />
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-[0.14em] text-[#DCE8DA] font-semibold block">
                Consumer Service Portal
              </span>
              <h1 className="heading-editorial text-2xl text-[#F8F5ED]">
                Citizen Account Access
              </h1>
            </div>
          </div>
        </div>

        {(mode === 'login' || mode === 'register') && (
          <div className="grid grid-cols-2 border-b border-[#EFE9DC] bg-[#F8F5ED] text-sm font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setInfo('');
              }}
              className={`py-3 text-center cursor-pointer transition ${
                mode === 'login'
                  ? 'bg-white text-[#174C3C] border-b-2 border-[#174C3C]'
                  : 'text-[#242824]/60 hover:text-[#174C3C]'
              }`}
            >
              Consumer Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
                setInfo('');
              }}
              className={`py-3 text-center cursor-pointer transition ${
                mode === 'register'
                  ? 'bg-white text-[#174C3C] border-b-2 border-[#174C3C]'
                  : 'text-[#242824]/60 hover:text-[#174C3C]'
              }`}
            >
              New Registration
            </button>
          </div>
        )}

        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-[#783D4B]/10 border border-[#783D4B]/30 text-[#783D4B] text-xs font-semibold">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-4 p-3 rounded-xl bg-[#DCE8DA] border border-[#239B75]/30 text-[#174C3C] text-xs font-semibold">
              {info}
            </div>
          )}

          {(mode === 'otp' || mode === 'forgot-reset') && simulatedOtp && (
            <div className="mb-4 p-3.5 rounded-xl bg-[#EFE9DC] border border-[#D6AD60] text-[#242824] text-xs">
              <div className="flex items-center justify-between font-bold mb-1">
                <span className="inline-flex items-center gap-1.5 text-[#174C3C]">
                  <Smartphone className="w-4 h-4" />
                  Simulated SMS / Email OTP Gateway
                </span>
                <button
                  type="button"
                  onClick={() => setOtpCode(simulatedOtp)}
                  className="underline text-[#C96F50] font-bold cursor-pointer"
                >
                  Auto-fill OTP
                </button>
              </div>
              <p>
                Verification code for <strong>{otpIdentifier}</strong>:{' '}
                <span className="font-mono text-sm font-extrabold px-2 py-0.5 rounded bg-white border border-[#D6AD60]">
                  {simulatedOtp}
                </span>
              </p>
            </div>
          )}

          {mode === 'login' && (
            <>
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#242824]/75 uppercase mb-1">
                    Email Address or Mobile Number
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g., ananya@example.com or 9861001122"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#174C3C]"
                  />
                </div>
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-xs font-semibold text-[#242824]/75 uppercase">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot-request');
                        setError('');
                        setInfo('');
                      }}
                      className="text-xs text-[#C96F50] hover:underline font-semibold cursor-pointer"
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
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#174C3C]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-4 rounded-xl bg-[#174C3C] hover:bg-[#10382C] text-[#F8F5ED] font-semibold text-sm transition disabled:opacity-50 cursor-pointer"
                >
                  {loading ? 'Verifying...' : 'Sign In & Send OTP'}
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-[#EFE9DC]">
                <p className="text-[11px] font-semibold uppercase text-[#242824]/55 mb-2">
                  Quick Demo Consumer Accounts
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fillDemoConsumer('ananya@example.com')}
                    className="text-xs px-3 py-1.5 rounded-lg bg-[#F8F5ED] hover:bg-[#DCE8DA] text-[#174C3C] border border-[#EFE9DC] font-medium cursor-pointer"
                  >
                    Ananya (Domestic · CON-884120)
                  </button>
                  <button
                    type="button"
                    onClick={() => fillDemoConsumer('rajesh@example.com')}
                    className="text-xs px-3 py-1.5 rounded-lg bg-[#F8F5ED] hover:bg-[#DCE8DA] text-[#174C3C] border border-[#EFE9DC] font-medium cursor-pointer"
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
                <label className="block text-xs font-semibold text-[#242824]/75 uppercase mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Consumer / Connection Holder Name"
                  className="w-full px-3 py-2 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#242824]/75 uppercase mb-1">
                    Consumer / Account ID
                  </label>
                  <input
                    type="text"
                    required
                    value={regAccountId}
                    onChange={(e) => setRegAccountId(e.target.value)}
                    placeholder="CON-901234"
                    className="w-full px-3 py-2 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#242824]/75 uppercase mb-1">
                    Consumer Category
                  </label>
                  <select
                    value={regCategory}
                    onChange={(e) => setRegCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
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
                  <label className="block text-xs font-semibold text-[#242824]/75 uppercase mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={regMobile}
                    onChange={(e) => setRegMobile(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full px-3 py-2 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#242824]/75 uppercase mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#242824]/75 uppercase mb-1">
                  Premises Address (Optional)
                </label>
                <input
                  type="text"
                  value={regAddress}
                  onChange={(e) => setRegAddress(e.target.value)}
                  placeholder="House/Plot No., Street, City"
                  className="w-full px-3 py-2 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#242824]/75 uppercase mb-1">
                  Create Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-[#174C3C] hover:bg-[#10382C] text-[#F8F5ED] font-semibold text-sm transition cursor-pointer"
              >
                {loading ? 'Creating Account...' : 'Register & Verify OTP'}
              </button>
            </form>
          )}

          {mode === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex items-center gap-2 text-[#174C3C] font-bold text-sm">
                <ShieldCheck className="w-5 h-5 text-[#239B75]" />
                <span>Two-Step OTP Verification</span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#242824]/75 uppercase mb-1">
                  6-Digit Verification Code
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  className="w-full px-3.5 py-2.5 text-center tracking-[0.35em] font-mono text-lg bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-[#239B75] hover:bg-[#174C3C] text-white font-semibold text-sm transition cursor-pointer"
              >
                {loading ? 'Verifying OTP...' : 'Verify & Enter Consumer Portal'}
              </button>
              <div className="flex justify-between text-xs pt-2">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  className="text-[#174C3C] font-semibold hover:underline cursor-pointer"
                >
                  Resend OTP
                </button>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="text-[#242824]/60 hover:underline cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          )}

          {mode === 'forgot-request' && (
            <form onSubmit={handleForgotRequest} className="space-y-4">
              <div className="flex items-center gap-2 text-[#174C3C] font-bold text-sm">
                <KeyRound className="w-4 h-4 text-[#C96F50]" />
                <span>Reset Consumer Password</span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#242824]/75 uppercase mb-1">
                  Registered Email or Mobile
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#242824]/75 uppercase mb-1">
                  Consumer / Account ID
                </label>
                <input
                  type="text"
                  required
                  value={forgotAccountId}
                  onChange={(e) => setForgotAccountId(e.target.value)}
                  placeholder="e.g., CON-884120"
                  className="w-full px-3 py-2 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#174C3C] hover:bg-[#10382C] text-[#F8F5ED] font-semibold text-sm cursor-pointer"
              >
                Send Password Reset OTP
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full text-center text-xs text-[#242824]/60 hover:underline cursor-pointer"
              >
                Cancel and return to Sign In
              </button>
            </form>
          )}

          {mode === 'forgot-reset' && (
            <form onSubmit={handleForgotReset} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#242824]/75 uppercase mb-1">
                  6-Digit Reset OTP
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#242824]/75 uppercase mb-1">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F8F5ED] border border-[#EFE9DC] rounded-xl"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#239B75] hover:bg-[#174C3C] text-white font-semibold text-sm cursor-pointer"
              >
                Verify OTP &amp; Save New Password
              </button>
            </form>
          )}
        </div>
      </div>

      <p className="text-center text-xs text-[#242824]/60">
        Your consumer account is strictly isolated—you only see complaints linked to your Consumer ID.
      </p>
    </div>
  );
};
