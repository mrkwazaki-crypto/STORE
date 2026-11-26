import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Database,
  Download,
  KeyRound,
  Lock,
  LogOut,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import { formatJalaliDateTime, formatToman, getRiskMeta, toPersianDigits } from '../lib/format';
import type { AuthUser } from '../types';

type AdminTab = 'overview' | 'users' | 'cases' | 'content' | 'finance' | 'crisis' | 'audit';

interface AdminPortalProps {
  currentUser: AuthUser | null;
  onAuthenticated: (user: AuthUser) => void;
  onLogout: () => void;
}

export function AdminPortal({ currentUser, onAuthenticated, onLogout }: AdminPortalProps) {
  // Auth stage state
  const [statusLoading, setStatusLoading] = useState(true);
  const [needsClaim, setNeedsClaim] = useState(false);
  const [authStage, setAuthStage] = useState<'login' | 'claim' | 'change_password' | 'mfa'>('login');
  const [username, setUsername] = useState('ostad firozi');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordChangeToken, setPasswordChangeToken] = useState('');
  const [mfaChallengeToken, setMfaChallengeToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [totpSetup, setTotpSetup] = useState<{
    totpSecret: string;
    recoveryCodes: string[];
    initialCodePreview?: string;
  } | null>(null);
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard state
  const [tab, setTab] = useState<AdminTab>('overview');
  const [toast, setToast] = useState('');

  const [kpis, setKpis] = useState<Record<string, number>>({});
  const [usersList, setUsersList] = useState<
    Array<{
      id: number;
      username: string;
      full_name: string;
      email: string;
      mobile: string;
      role_id: number;
      role_name: string;
      role_label: string;
      is_active: number;
      created_at: string;
    }>
  >([]);
  const [rolesList, setRolesList] = useState<Array<{ id: number; name: string; label_fa: string; description: string }>>([]);
  const [casesData, setCasesData] = useState<{
    individualCases: Array<{ id: number; case_code: string; full_name: string; mobile: string; goal: string; status: string }>;
    coupleCases: Array<{ id: number; case_code: string; partner_a_name: string; partner_b_name: string | null; status: string }>;
  }>({ individualCases: [], coupleCases: [] });
  const [specialists, setSpecialists] = useState<Array<{ id: number; full_name: string; specialty: string }>>([]);
  const [assessmentsMeta, setAssessmentsMeta] = useState<{
    dimensions: Array<{ id: number; title_fa: string }>;
    questions: Array<{ id: number; dimension_id: number; question_text: string }>;
  }>({ dimensions: [], questions: [] });
  const [financeData, setFinanceData] = useState<{
    requests: Array<{
      id: number;
      applicant_name: string;
      support_type: string;
      requested_amount_toman: number;
      approved_amount_toman: number;
      status: string;
      priority: string;
      reason: string;
    }>;
    sponsors: Array<{ id: number; name: string; sponsor_type: string; total_budget_toman: number; allocated_toman: number }>;
    payments: Array<{ id: number; invoice_number: string; payer_name: string; title: string; amount_toman: number; status: string }>;
  }>({ requests: [], sponsors: [], payments: [] });
  const [crisisData, setCrisisData] = useState<{
    alerts: Array<{
      id: number;
      full_name: string;
      severity: string;
      category: string;
      description: string;
      auto_referral_target: string;
      status: string;
      created_at: string;
    }>;
    followups: Array<{ id: number; full_name: string; milestone_label: string; satisfaction_score: number; challenges: string }>;
    complaints: Array<{ id: number; full_name: string; subject: string; details: string; status: string; admin_response: string }>;
  }>({ alerts: [], followups: [], complaints: [] });
  const [auditLogs, setAuditLogs] = useState<
    Array<{
      id: number;
      actor_username: string;
      action: string;
      resource_type: string;
      details: string;
      ip_address: string;
      severity: string;
      created_at: string;
    }>
  >([]);
  const [settingsList, setSettingsList] = useState<Array<{ key: string; value: string }>>([]);

  // Admin forms
  const [newUser, setNewUser] = useState({
    fullName: '',
    email: '',
    mobile: '',
    password: '',
    roleName: 'specialist',
    specialistDomain: 'psychology',
    specialty: 'مشاور خانواده',
    licenseNumber: '',
    feeToman: 550000,
  });
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [deleteConfirmPw, setDeleteConfirmPw] = useState('');
  const [newQuestion, setNewQuestion] = useState({ dimensionId: 1, questionText: '' });
  const [newCourse, setNewCourse] = useState({ title: '', description: '', instructorName: '', durationHours: 8 });
  const [referralForm, setReferralForm] = useState({ caseId: 0, toSpecialistId: 0, reason: '' });

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  }

  useEffect(() => {
    if (currentUser && currentUser.role === 'super_admin') {
      setStatusLoading(false);
      loadAdminDashboard().catch(() => {});
      return;
    }
    apiRequest<{ needsClaim: boolean }>('/auth/admin/status')
      .then((res) => {
        setNeedsClaim(res.needsClaim);
        setAuthStage(res.needsClaim ? 'claim' : 'login');
      })
      .catch(() => {})
      .finally(() => setStatusLoading(false));
  }, [currentUser]);

  async function loadAdminDashboard() {
    const [ov, us, cs, sp, as, fin, cr, au, st] = await Promise.all([
      apiRequest<{ kpis: Record<string, number> }>('/admin/overview'),
      apiRequest<{ users: typeof usersList; roles: typeof rolesList }>('/admin/users'),
      apiRequest<typeof casesData>('/admin/cases'),
      apiRequest<{ specialists: typeof specialists }>('/specialists'),
      apiRequest<typeof assessmentsMeta>('/admin/assessments'),
      apiRequest<typeof financeData>('/admin/support'),
      apiRequest<typeof crisisData>('/admin/crisis'),
      apiRequest<{ logs: typeof auditLogs }>('/admin/audit-logs'),
      apiRequest<{ settings: typeof settingsList }>('/admin/settings'),
    ]);
    setKpis(ov.kpis);
    setUsersList(us.users);
    setRolesList(us.roles);
    setCasesData(cs);
    setSpecialists(sp.specialists);
    setAssessmentsMeta(as);
    setFinanceData(fin);
    setCrisisData(cr);
    setAuditLogs(au.logs);
    setSettingsList(st.settings);
    if (cs.individualCases[0] && !referralForm.caseId) {
      setReferralForm((f) => ({ ...f, caseId: cs.individualCases[0].id }));
    }
    if (sp.specialists[0] && !referralForm.toSpecialistId) {
      setReferralForm((f) => ({ ...f, toSpecialistId: sp.specialists[0].id }));
    }
  }

  async function handleClaim(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = await apiRequest<{
        mfaChallengeToken: string;
        totpSecret: string;
        recoveryCodes: string[];
        initialCodePreview: string;
      }>('/auth/admin/claim', {
        method: 'POST',
        body: { password, confirmPassword },
      });
      setMfaChallengeToken(res.mfaChallengeToken);
      setTotpSetup({
        totpSecret: res.totpSecret,
        recoveryCodes: res.recoveryCodes,
        initialCodePreview: res.initialCodePreview,
      });
      setMfaCode(res.initialCodePreview || '');
      setAuthStage('mfa');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'خطا در فعال‌سازی حساب مدیر');
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleAdminLogin(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = await apiRequest<{
        requiresPasswordChange?: boolean;
        passwordChangeToken?: string;
        requiresMfa?: boolean;
        mfaChallengeToken?: string;
        totpSecret?: string;
        recoveryCodes?: string[];
        initialCodePreview?: string;
      }>('/auth/admin/login', {
        method: 'POST',
        body: { username, password },
      });
      if (res.requiresPasswordChange && res.passwordChangeToken) {
        setPasswordChangeToken(res.passwordChangeToken);
        if (res.totpSecret && res.recoveryCodes) {
          setTotpSetup({
            totpSecret: res.totpSecret,
            recoveryCodes: res.recoveryCodes,
            initialCodePreview: res.initialCodePreview,
          });
        }
        setPassword('');
        setConfirmPassword('');
        setAuthStage('change_password');
      } else if (res.requiresMfa && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
        setAuthStage('mfa');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'ورود ناموفق بود.');
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleBootstrapPasswordChange(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = await apiRequest<{ mfaChallengeToken: string }>('/auth/admin/change-password', {
        method: 'POST',
        body: { passwordChangeToken, newPassword: password, confirmPassword },
      });
      setMfaChallengeToken(res.mfaChallengeToken);
      if (totpSetup?.initialCodePreview) setMfaCode(totpSetup.initialCodePreview);
      setAuthStage('mfa');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'خطا در تغییر رمز');
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleVerifyMfa(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/auth/admin/verify-mfa', {
        method: 'POST',
        body: { mfaChallengeToken, code: mfaCode },
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'کد MFA نامعتبر است.');
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/admin/users', {
        method: 'POST',
        body: newUser,
      });
      notify(res.message);
      setNewUser({ ...newUser, fullName: '', email: '', mobile: '', password: '' });
      await loadAdminDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'خطا در ایجاد کاربر');
    }
  }

  async function handleDeleteUser() {
    if (!deleteTargetId) return;
    try {
      const res = await apiRequest<{ message: string }>(`/admin/users/${deleteTargetId}`, {
        method: 'DELETE',
        body: { confirmPassword: deleteConfirmPw },
      });
      notify(res.message);
      setDeleteTargetId(null);
      setDeleteConfirmPw('');
      await loadAdminDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'حذف انجام نشد');
    }
  }

  async function handleReviewSupport(id: number, status: string, sponsorId?: number, amount?: number) {
    try {
      const res = await apiRequest<{ message: string }>(`/admin/support/${id}`, {
        method: 'PATCH',
        body: { status, sponsorId, approvedAmountToman: amount },
      });
      notify(res.message);
      await loadAdminDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'خطا در بررسی درخواست');
    }
  }

  async function handleUpdateCrisis(id: number, status: string) {
    await apiRequest(`/admin/crisis/${id}`, { method: 'PATCH', body: { status } });
    notify('وضعیت هشدار بحران به‌روزرسانی شد.');
    await loadAdminDashboard();
  }

  async function handleSaveSettings() {
    await apiRequest('/admin/settings', { method: 'PUT', body: { settings: settingsList } });
    notify('تنظیمات سامانه ذخیره شد.');
    await loadAdminDashboard();
  }

  async function handleDownloadBackup() {
    const snap = await apiRequest<Record<string, unknown>>('/admin/backup');
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hamrah-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('فایل پشتیبان دریافت شد.');
  }

  // If not authenticated as super_admin, render isolated Admin Gate
  if (!currentUser || currentUser.role !== 'super_admin') {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3 border-b border-slate-200 pb-4">
            <div className="p-2.5 bg-slate-900 text-white rounded-lg">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">درگاه اختصاصی مدیر اصلی سیستم</h1>
              <p className="text-xs text-slate-500">شناسه مجاز: ostad firozi · حفاظت‌شده با MFA</p>
            </div>
          </div>

          {authError && (
            <div className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg" role="alert">
              {authError}
            </div>
          )}

          {statusLoading ? (
            <p className="text-sm text-slate-500">در حال بررسی وضعیت امنیتی پنل...</p>
          ) : authStage === 'claim' && needsClaim ? (
            <form onSubmit={handleClaim} className="space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 leading-relaxed">
                <strong>تنظیم اولیه حساب مدیر ارشد:</strong> هنوز رمز عبوری برای حساب{' '}
                <span className="font-mono-tabular font-bold">ostad firozi</span> ثبت نشده است. رمز قوی خود را تعیین
                کنید تا قفل امنیتی اولیه و تایید دو مرحله‌ای فعال شود.
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">نام کاربری مدیر</label>
                <input
                  type="text"
                  disabled
                  value="ostad firozi"
                  dir="ltr"
                  className="w-full px-3 py-2 text-sm text-left font-mono-tabular bg-slate-100 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">رمز عبور جدید مدیر (حداقل ۸ کاراکتر، حرف و عدد)</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">تکرار رمز عبور</label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                {authSubmitting ? 'در حال ثبت و پیکربندی MFA...' : 'ثبت رمز و فعال‌سازی احراز هویت دو مرحله‌ای'}
              </button>
            </form>
          ) : authStage === 'login' ? (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">نام کاربری مدیر</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2 text-sm text-left font-mono-tabular border border-slate-300 rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">رمز عبور</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>{authSubmitting ? 'در حال بررسی...' : 'ادامه به مرحله تایید دو مرحله‌ای'}</span>
              </button>
            </form>
          ) : authStage === 'change_password' ? (
            <form onSubmit={handleBootstrapPasswordChange} className="space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                رمز اولیه یکبارمصرف است. برای ادامه، رمز عبور دائمی و قوی جدید تعیین کنید.
              </div>
              <input
                type="password"
                required
                placeholder="رمز عبور جدید"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="password"
                required
                placeholder="تکرار رمز عبور جدید"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="w-full py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                تغییر اجباری رمز و ادامه به MFA
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyMfa} className="space-y-4">
              {totpSetup && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
                  <p className="font-bold text-slate-900">اطلاعات همگام‌سازی MFA (فقط یک بار نمایش داده می‌شود):</p>
                  <p className="text-slate-600">
                    کلید TOTP: <strong className="font-mono-tabular select-all text-slate-900">{totpSetup.totpSecret}</strong>
                  </p>
                  <p className="text-slate-600">کدهای بازیابی یکبارمصرف (ذخیره کنید):</p>
                  <div className="grid grid-cols-2 gap-1 font-mono-tabular text-[11px] text-slate-800">
                    {totpSetup.recoveryCodes.map((rc) => (
                      <span key={rc} className="bg-white border border-slate-200 px-2 py-1 rounded text-center">
                        {rc}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  کد ۶ رقمی احراز هویت دو مرحله‌ای (یا یکی از کدهای بازیابی)
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="123456"
                  className="w-full px-3 py-2 text-sm text-center font-mono-tabular border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>تایید MFA و ورود به داشبورد</span>
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // Authenticated Super Admin Workspace
  const adminTabs: Array<{ id: AdminTab; label: string; icon: typeof Activity }> = [
    { id: 'overview', label: 'نمای کلی و شاخص‌ها', icon: Activity },
    { id: 'users', label: 'کاربران، نقش‌ها و RBAC', icon: Users },
    { id: 'cases', label: 'پرونده‌ها و ارجاعات', icon: Database },
    { id: 'content', label: 'دوره‌ها و ارزیابی‌ها', icon: BookOpen },
    { id: 'finance', label: 'حمایت اقتصادی و مالی', icon: Wallet },
    { id: 'crisis', label: 'بحران، پیگیری ۵ ساله و شکایات', icon: AlertTriangle },
    { id: 'audit', label: 'لاگ ممیزی، تنظیمات و بکاپ', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <aside className="hidden lg:flex lg:flex-col w-64 bg-slate-900 text-slate-100 shrink-0">
        <div className="p-5 border-b border-slate-800 space-y-1">
          <p className="text-sm font-bold text-white">پنل مدیریت مرکزی</p>
          <p className="text-xs text-slate-400 font-mono-tabular">{currentUser.username}</p>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {adminTabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  tab === t.id ? 'bg-teal-700 text-white font-bold' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="p-4 border-t border-slate-800">
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 py-2 text-xs font-semibold text-rose-300 bg-rose-950/50 hover:bg-rose-950 rounded-lg cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>خروج امن مدیر</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <h1 className="text-base font-bold text-slate-900">
            {adminTabs.find((t) => t.id === tab)?.label}
          </h1>
          <div className="flex items-center gap-2 lg:hidden">
            <select
              value={tab}
              onChange={(e) => setTab(e.target.value as AdminTab)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            >
              {adminTabs.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            <button type="button" onClick={onLogout} className="px-3 py-1.5 text-xs bg-rose-50 text-rose-700 rounded-lg">
              خروج
            </button>
          </div>
          <a
            href="/api/v1/docs"
            target="_blank"
            rel="noreferrer"
            className="hidden sm:inline-block text-xs font-medium text-teal-800 hover:underline"
          >
            مستندات OpenAPI
          </a>
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto space-y-6">
          {toast && (
            <div className="p-3.5 bg-teal-50 border border-teal-200 text-teal-900 text-sm rounded-xl">{toast}</div>
          )}

          {tab === 'overview' && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'کل کاربران سامانه', val: toPersianDigits(kpis.usersCount || 0) },
                { label: 'پرونده‌های فردی', val: toPersianDigits(kpis.casesCount || 0) },
                { label: 'پرونده‌های مشترک زوج', val: toPersianDigits(kpis.couplesCount || 0) },
                { label: 'جلسات مشاوره ثبت‌شده', val: toPersianDigits(kpis.appointmentsCount || 0) },
                { label: 'هشدارهای بحران باز', val: toPersianDigits(kpis.openCrisisCount || 0) },
                { label: 'درخواست‌های حمایت در انتظار', val: toPersianDigits(kpis.pendingSupportCount || 0) },
                { label: 'درآمد عملیاتی وصول‌شده', val: formatToman(kpis.operationalRevenueToman || 0) },
                { label: 'منابع حمایتی تخصیص‌یافته', val: formatToman(kpis.supportFundAllocatedToman || 0) },
              ].map((card) => (
                <div key={card.label} className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">{card.label}</p>
                  <p className="text-xl font-extrabold text-slate-900 mt-2 tabular-nums-fa">{card.val}</p>
                </div>
              ))}
            </div>
          )}

          {tab === 'users' && (
            <div className="space-y-6">
              <form onSubmit={handleCreateUser} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">افزودن متخصص، مسئول پذیرش یا مدیر مجموعه</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <input
                    type="text"
                    required
                    placeholder="نام و نام خانوادگی"
                    value={newUser.fullName}
                    onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="email"
                    required
                    dir="ltr"
                    placeholder="email@example.ir"
                    value={newUser.email}
                    onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                    className="px-3 py-2 text-sm text-left border border-slate-300 rounded-lg"
                  />
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    placeholder="0912..."
                    value={newUser.mobile}
                    onChange={(e) => setNewUser({ ...newUser, mobile: e.target.value })}
                    className="px-3 py-2 text-sm text-left border border-slate-300 rounded-lg"
                  />
                  <input
                    type="password"
                    required
                    placeholder="رمز عبور (حداقل ۸ کاراکتر)"
                    value={newUser.password}
                    onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <select
                    value={newUser.roleName}
                    onChange={(e) => setNewUser({ ...newUser, roleName: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {rolesList.filter((r) => r.name !== 'super_admin').map((r) => (
                      <option key={r.id} value={r.name}>
                        {r.label_fa}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="شماره پروانه / تخصص"
                    value={newUser.licenseNumber}
                    onChange={(e) => setNewUser({ ...newUser, licenseNumber: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  ایجاد حساب کاربری
                </button>
              </form>

              {deleteTargetId !== null && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-5 space-y-3">
                  <p className="text-sm font-bold text-rose-900">
                    تایید امنیتی دوگانه: برای حذف دائم کاربر شماره {toPersianDigits(deleteTargetId)} رمز عبور مدیر را مجدداً وارد کنید:
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <input
                      type="password"
                      value={deleteConfirmPw}
                      onChange={(e) => setDeleteConfirmPw(e.target.value)}
                      placeholder="رمز عبور مدیر اصلی"
                      className="px-3 py-2 text-sm border border-rose-300 rounded-lg bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleDeleteUser}
                      className="px-4 py-2 bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                    >
                      تایید و حذف دائم
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTargetId(null)}
                      className="px-4 py-2 bg-white text-slate-700 text-xs rounded-lg border border-slate-300 cursor-pointer"
                    >
                      انصراف
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="p-3.5">نام</th>
                      <th className="p-3.5">موبایل / شناسه</th>
                      <th className="p-3.5">نقش RBAC</th>
                      <th className="p-3.5">وضعیت</th>
                      <th className="p-3.5">اقدام</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {usersList.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="p-3.5 font-bold text-slate-900">{u.full_name}</td>
                        <td className="p-3.5 font-mono-tabular">{u.username}</td>
                        <td className="p-3.5">{u.role_label}</td>
                        <td className="p-3.5">{u.is_active ? 'فعال' : 'غیرفعال'}</td>
                        <td className="p-3.5 flex items-center gap-2">
                          {u.role_name !== 'super_admin' && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiRequest(`/admin/users/${u.id}/role`, {
                                    method: 'PATCH',
                                    body: { isActive: !u.is_active },
                                  });
                                  await loadAdminDashboard();
                                }}
                                className="px-2.5 py-1 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                              >
                                {u.is_active ? 'تعلیق' : 'فعالسازی'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTargetId(u.id)}
                                className="px-2.5 py-1 bg-rose-50 text-rose-700 rounded hover:bg-rose-100 cursor-pointer"
                              >
                                حذف
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'cases' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">ارجاع پرونده به متخصص</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <select
                    value={referralForm.caseId}
                    onChange={(e) => setReferralForm({ ...referralForm, caseId: Number(e.target.value) })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {casesData.individualCases.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.case_code} — {c.full_name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={referralForm.toSpecialistId}
                    onChange={(e) => setReferralForm({ ...referralForm, toSpecialistId: Number(e.target.value) })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {specialists.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.specialty})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="علت ارجاع..."
                    value={referralForm.reason}
                    onChange={(e) => setReferralForm({ ...referralForm, reason: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await apiRequest<{ message: string }>('/admin/referrals', {
                        method: 'POST',
                        body: referralForm,
                      });
                      notify(res.message);
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'خطا');
                    }
                  }}
                  className="px-4 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  ثبت ارجاع تخصصی
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                  <div className="p-4 font-bold text-sm text-slate-900">پرونده‌های فردی</div>
                  {casesData.individualCases.map((c) => (
                    <div key={c.id} className="p-4 text-xs flex justify-between">
                      <div>
                        <p className="font-bold text-slate-900">{c.full_name}</p>
                        <p className="text-slate-500 font-mono-tabular">{c.case_code} · {c.goal || 'در حال تکمیل'}</p>
                      </div>
                      <span className="font-semibold text-teal-800">{c.status}</span>
                    </div>
                  ))}
                </div>
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                  <div className="p-4 font-bold text-sm text-slate-900">پرونده‌های مشترک زوج</div>
                  {casesData.coupleCases.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500">هنوز پرونده زوج ایجاد نشده است.</div>
                  ) : (
                    casesData.coupleCases.map((c) => (
                      <div key={c.id} className="p-4 text-xs flex justify-between">
                        <div>
                          <p className="font-bold text-slate-900">
                            {c.partner_a_name} و {c.partner_b_name || 'در انتظار'}
                          </p>
                          <p className="text-slate-500 font-mono-tabular">{c.case_code}</p>
                        </div>
                        <span className="font-semibold text-teal-800">{c.status}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'content' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">افزودن سوال به فرم‌های ارزیابی هفت‌گانه</h2>
                <select
                  value={newQuestion.dimensionId}
                  onChange={(e) => setNewQuestion({ ...newQuestion, dimensionId: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {assessmentsMeta.dimensions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title_fa}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={3}
                  placeholder="متن سوال جدید ارزیابی..."
                  value={newQuestion.questionText}
                  onChange={(e) => setNewQuestion({ ...newQuestion, questionText: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiRequest<{ message: string }>('/admin/assessments/questions', {
                      method: 'POST',
                      body: newQuestion,
                    });
                    setNewQuestion({ ...newQuestion, questionText: '' });
                    notify(res.message);
                    await loadAdminDashboard();
                  }}
                  className="px-4 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  افزودن سوال ارزیابی
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">افزودن دوره آموزشی جدید</h2>
                <input
                  type="text"
                  placeholder="عنوان دوره"
                  value={newCourse.title}
                  onChange={(e) => setNewCourse({ ...newCourse, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="نام مدرس"
                  value={newCourse.instructorName}
                  onChange={(e) => setNewCourse({ ...newCourse, instructorName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <textarea
                  rows={2}
                  placeholder="توضیحات دوره"
                  value={newCourse.description}
                  onChange={(e) => setNewCourse({ ...newCourse, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiRequest<{ message: string }>('/admin/courses', {
                      method: 'POST',
                      body: newCourse,
                    });
                    setNewCourse({ title: '', description: '', instructorName: '', durationHours: 8 });
                    notify(res.message);
                  }}
                  className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  ایجاد دوره جدید
                </button>
              </div>
            </div>
          )}

          {tab === 'finance' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">افشای مالی و تفکیک حساب منابع حمایتی خیرین</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {financeData.sponsors.map((sp) => (
                    <div key={sp.id} className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs">
                      <p className="font-bold text-slate-900">{sp.name}</p>
                      <p className="text-slate-500">{sp.sponsor_type}</p>
                      <p className="tabular-nums-fa">بودجه کل: {formatToman(sp.total_budget_toman)}</p>
                      <p className="font-bold text-teal-800 tabular-nums-fa">
                        تخصیص‌یافته: {formatToman(sp.allocated_toman)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                <div className="p-4 font-bold text-sm text-slate-900">بررسی درخواست‌های حمایت اقتصادی</div>
                {financeData.requests.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500">درخواستی وجود ندارد.</div>
                ) : (
                  financeData.requests.map((r) => (
                    <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-bold text-slate-900">
                          {r.applicant_name} · {r.support_type} ({formatToman(r.requested_amount_toman)})
                        </p>
                        <p className="text-slate-600 mt-1">{r.reason}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-semibold text-slate-700">{r.status}</span>
                        {r.status === 'در حال بررسی' && financeData.sponsors[0] && (
                          <button
                            type="button"
                            onClick={() =>
                              handleReviewSupport(
                                r.id,
                                'تایید و تخصیص‌یافته',
                                financeData.sponsors[0].id,
                                r.requested_amount_toman
                              )
                            }
                            className="px-3 py-1.5 bg-teal-700 text-white rounded-lg cursor-pointer"
                          >
                            تایید و تخصیص از صندوق
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'crisis' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                <div className="p-4 font-bold text-sm text-slate-900">هشدارهای بحران و ارجاعات اضطراری</div>
                {crisisData.alerts.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500">هشدار بحرانی ثبت نشده است.</div>
                ) : (
                  crisisData.alerts.map((al) => {
                    const meta = getRiskMeta(al.severity);
                    return (
                      <div key={al.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div className="space-y-1">
                          <span className={`inline-block px-2 py-0.5 rounded border font-bold ${meta.surfaceClass} ${meta.textClass}`}>
                            {meta.label}
                          </span>
                          <p className="font-bold text-slate-900">
                            {al.full_name} · {al.category}
                          </p>
                          <p className="text-slate-600">{al.description}</p>
                          <p className="text-teal-800">ارجاع: {al.auto_referral_target}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleUpdateCrisis(al.id, 'تحت مداخله تخصصی')}
                          className="px-3 py-1.5 bg-slate-900 text-white rounded-lg shrink-0 cursor-pointer"
                        >
                          ثبت پیگیری تخصصی
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                <div className="p-4 font-bold text-sm text-slate-900">شکایات و بازخوردها</div>
                {crisisData.complaints.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500">شکایتی ثبت نشده است.</div>
                ) : (
                  crisisData.complaints.map((c) => (
                    <div key={c.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-bold text-slate-900">{c.full_name} · {c.subject}</p>
                        <p className="text-slate-600">{c.details}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/admin/complaints/${c.id}`, {
                            method: 'PATCH',
                            body: { status: 'بررسی و پاسخ داده شد', adminResponse: 'موضوع در دست پیگیری نظارتی قرار گرفت.' },
                          });
                          await loadAdminDashboard();
                        }}
                        className="px-3 py-1.5 bg-teal-700 text-white rounded-lg shrink-0 cursor-pointer"
                      >
                        ثبت پاسخ نظارتی
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h2 className="text-base font-bold text-slate-900">تنظیمات عمومی سامانه</h2>
                  <div className="space-y-3">
                    {settingsList.map((st, idx) => (
                      <div key={st.key} className="grid grid-cols-2 gap-3 items-center text-xs">
                        <span className="font-mono-tabular text-slate-600">{st.key}</span>
                        <input
                          type="text"
                          value={st.value}
                          onChange={(e) => {
                            const copy = [...settingsList];
                            copy[idx] = { ...st, value: e.target.value };
                            setSettingsList(copy);
                          }}
                          className="px-3 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    className="px-4 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    ذخیره تنظیمات
                  </button>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h2 className="text-base font-bold text-slate-900">پشتیبان‌گیری پایگاه داده</h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    دریافت خروجی ساختاری و امن از جداول و وضعیت سامانه برای نگهداری در مخزن پشتیبان.
                  </p>
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>دانلود فایل پشتیبان JSON</span>
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <div className="p-4 border-b border-slate-200 font-bold text-sm text-slate-900">
                  گزارش جامع ممیزی امنیت (Audit Log)
                </div>
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="p-3">زمان شمسی</th>
                      <th className="p-3">عامل</th>
                      <th className="p-3">عملیات</th>
                      <th className="p-3">جزئیات</th>
                      <th className="p-3">IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="p-3 font-mono-tabular whitespace-nowrap">{formatJalaliDateTime(log.created_at)}</td>
                        <td className="p-3 font-mono-tabular">{log.actor_username}</td>
                        <td className="p-3 font-mono-tabular text-slate-800">{log.action}</td>
                        <td className="p-3">{log.details}</td>
                        <td className="p-3 font-mono-tabular">{log.ip_address}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
