import { useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { AppRoute, AuthUser } from '../types';

interface AuthViewsProps {
  mode: 'login' | 'register' | 'forgot-password';
  onNavigate: (route: AppRoute) => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthViews({ mode, onNavigate, onAuthenticated }: AuthViewsProps) {
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register state (2 steps)
  const [regStep, setRegStep] = useState<1 | 2>(1);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptConsent, setAcceptConsent] = useState(false);

  // Forgot password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetRequested, setResetRequested] = useState(false);
  const [sandboxCodeHint, setSandboxCodeHint] = useState('');

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: { identifier, password: loginPassword },
      });
      setAuthToken(data.token);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ورود ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (regStep === 1) {
      if (!fullName.trim() || !email.trim() || !mobile.trim() || regPassword.length < 8) {
        setError('لطفاً تمام فیلدها را با رمز عبور حداقل ۸ کاراکتر (حروف انگلیسی و عدد) تکمیل کنید.');
        return;
      }
      setRegStep(2);
      return;
    }

    setLoading(true);
    try {
      const data = await apiRequest<{ token: string; user: AuthUser }>('/auth/register', {
        method: 'POST',
        body: {
          fullName,
          email,
          mobile,
          password: regPassword,
          acceptPrivacy,
          acceptTerms,
          acceptInformedConsent: acceptConsent,
        },
      });
      setAuthToken(data.token);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت‌نام انجام نشد.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestReset(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const data = await apiRequest<{ message: string; sandboxCode?: string }>('/auth/password/forgot', {
        method: 'POST',
        body: { email: resetEmail },
      });
      setResetRequested(true);
      setNotice(data.message);
      if (data.sandboxCode) setSandboxCodeHint(data.sandboxCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ارسال کد بازیابی ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmReset(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest<{ message: string }>('/auth/password/reset', {
        method: 'POST',
        body: { email: resetEmail, code: resetCode, newPassword },
      });
      setNotice(data.message);
      setTimeout(() => onNavigate('/login'), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تغییر رمز عبور ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4">
      <div className="max-w-lg w-full mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>بازگشت به صفحه اصلی</span>
          </button>
          <span className="text-sm font-bold text-slate-900">همراه ازدواج پایدار</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          {/* Segmented switcher between login and register */}
          {mode !== 'forgot-password' && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  onNavigate('/login');
                }}
                className={`py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ورود به حساب
              </button>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  onNavigate('/register');
                }}
                className={`py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ثبت‌نام متقاضی جدید
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-lg" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="p-3.5 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
              {notice}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1">
                <h1 className="text-xl font-bold text-slate-900">ورود کاربران و متخصصان</h1>
                <p className="text-xs text-slate-500">
                  ایمیل یا شماره موبایل ثبت‌شده خود را برای دسترسی به پرونده وارد کنید.
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="login-id" className="block text-sm font-medium text-slate-700">
                  شماره موبایل یا ایمیل
                </label>
                <input
                  id="login-id"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="09123456789 یا name@example.ir"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="login-pw" className="block text-sm font-medium text-slate-700">
                  رمز عبور
                </label>
                <input
                  id="login-pw"
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/forgot-password')}
                  className="text-xs font-medium text-teal-800 hover:underline cursor-pointer"
                >
                  رمز عبور را فراموش کرده‌ام
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>{loading ? 'در حال بررسی...' : 'ورود امن به سامانه'}</span>
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">ثبت‌نام و تشکیل پرونده اولیه</h1>
                  <p className="text-xs text-slate-500 mt-1">
                    {regStep === 1 ? 'مرحله ۱ از ۲ · مشخصات هویتی و امنیتی' : 'مرحله ۲ از ۲ · قوانین محرمانگی و رضایت آگاهانه'}
                  </p>
                </div>
                <span className="text-xs font-semibold text-teal-800 tabular-nums-fa">گام {regStep} / ۲</span>
              </div>

              {regStep === 1 ? (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700">
                      نام و نام خانوادگی
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="مثال: سارا محمدی"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="reg-mobile" className="block text-sm font-medium text-slate-700">
                        شماره موبایل
                      </label>
                      <input
                        id="reg-mobile"
                        type="tel"
                        required
                        dir="ltr"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        placeholder="09123456789"
                        className="w-full px-3.5 py-2.5 text-sm text-left border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700">
                        ایمیل
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        required
                        dir="ltr"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="user@example.ir"
                        className="w-full px-3.5 py-2.5 text-sm text-left border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="reg-pw" className="block text-sm font-medium text-slate-700">
                      رمز عبور (حداقل ۸ کاراکتر، شامل حروف انگلیسی و عدد)
                    </label>
                    <input
                      id="reg-pw"
                      type="password"
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    ادامه به مرحله تایید قوانین
                  </button>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-sm text-slate-700">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptPrivacy}
                        onChange={(e) => setAcceptPrivacy(e.target.checked)}
                        className="mt-1 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                      />
                      <span>
                        <strong>سیاست محرمانگی داده‌ها:</strong> مطلع هستم که داده‌های روانشناختی، پزشکی و مالی به
                        صورت رمزنگاری‌شده نگهداری شده و تنها توسط متخصصان مجاز در حدود وظایف قانونی قابل دسترسی است.
                      </span>
                    </label>

                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptConsent}
                        onChange={(e) => setAcceptConsent(e.target.checked)}
                        className="mt-1 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                      />
                      <span>
                        <strong>رضایت آگاهانه:</strong> با آگاهی کامل با پردازش پاسخ‌های ارزیابی هفت‌گانه و نمایش
                        توافقات مشترک (صرفاً پس از اتصال با رضایت طرف مقابل) موافقت می‌کنم.
                      </span>
                    </label>

                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptTerms}
                        onChange={(e) => setAcceptTerms(e.target.checked)}
                        className="mt-1 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                      />
                      <span>
                        <strong>قوانین و حدود مسئولیت:</strong> می‌دانم شاخص‌های ارزیابی و نقشه زندگی مشترک ماهیت
                        آموزشی-راهنما داشته و جایگزین تشخیص بالینی یا سند حقوقی رسمی نیستند.
                      </span>
                    </label>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setRegStep(1)}
                      className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      بازگشت
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 py-2.5 px-4 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>{loading ? 'در حال ثبت پرونده...' : 'تکمیل ثبت‌نام و ورود به داشبورد'}</span>
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}

          {mode === 'forgot-password' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">بازیابی امن رمز عبور</h1>
                <p className="text-xs text-slate-500 mt-1">
                  ارسال کد تایید یکبارمصرف به ایمیل ثبت‌شده شما
                </p>
              </div>

              {!resetRequested ? (
                <form onSubmit={handleRequestReset} className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="reset-email" className="block text-sm font-medium text-slate-700">
                      ایمیل حساب کاربری
                    </label>
                    <input
                      id="reset-email"
                      type="email"
                      required
                      dir="ltr"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm text-left border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    {loading ? 'در حال ارسال...' : 'دریافت کد یکبارمصرف'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleConfirmReset} className="space-y-4">
                  {sandboxCodeHint && (
                    <div className="p-3 text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg">
                      کد تایید آزمایشی صادرشده: <strong className="font-mono-tabular">{sandboxCodeHint}</strong>
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <label htmlFor="reset-code" className="block text-sm font-medium text-slate-700">
                      کد تایید ۶ رقمی
                    </label>
                    <input
                      id="reset-code"
                      type="text"
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="reset-new-pw" className="block text-sm font-medium text-slate-700">
                      رمز عبور جدید
                    </label>
                    <input
                      id="reset-new-pw"
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>تایید و ثبت رمز جدید</span>
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                بازگشت به صفحه ورود
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="w-4 h-4 text-teal-700" />
          <span>رمزهای عبور با الگوریتم مقاوم هش شده و نشست‌ها با امضای دیجیتال محافظت می‌شوند.</span>
        </div>
      </div>
    </div>
  );
}
