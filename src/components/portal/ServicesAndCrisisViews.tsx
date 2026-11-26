import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Bell, Calendar, CreditCard, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatJalaliDate, formatToman, getRiskMeta, toPersianDigits } from '../../lib/format';
import type { AuthUser, SpecialistItem } from '../../types';
import { ResilientImage } from '../ResilientImage';

export function SpecialistsAndBookingView({ onNotify }: { onNotify: (msg: string) => void }) {
  const [specialists, setSpecialists] = useState<SpecialistItem[]>([]);
  const [appointments, setAppointments] = useState<
    Array<{
      id: number;
      specialist_name: string;
      specialty: string;
      slot_label: string;
      scheduled_date_jalali: string;
      topic: string;
      status: string;
      fee_toman: number;
      sessionReport: string | null;
    }>
  >([]);
  const [selectedSpec, setSelectedSpec] = useState<number>(0);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [dateJalali, setDateJalali] = useState('۱۴۰۵/۰۹/۱۵');
  const [topic, setTopic] = useState('');

  async function load() {
    const [spRes, apRes] = await Promise.all([
      apiRequest<{ specialists: SpecialistItem[] }>('/specialists'),
      apiRequest<{ appointments: typeof appointments }>('/appointments'),
    ]);
    setSpecialists(spRes.specialists);
    setAppointments(apRes.appointments);
    if (spRes.specialists.length > 0 && !selectedSpec) {
      setSelectedSpec(spRes.specialists[0].id);
      setSelectedSlot(spRes.specialists[0].availableSlots[0] || '');
    }
  }

  useEffect(() => {
    load().catch(() => {});
  }, []);

  async function handleBook(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/appointments', {
        method: 'POST',
        body: {
          specialistId: selectedSpec,
          slotLabel: selectedSlot,
          scheduledDateJalali: dateJalali,
          topic,
        },
      });
      setTopic('');
      onNotify(res.message);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'خطا در رزرو نوبت');
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {specialists.map((sp) => (
          <div
            key={sp.id}
            className={`bg-white border rounded-xl p-5 flex items-start gap-4 transition-colors ${
              selectedSpec === sp.id ? 'border-teal-700 ring-1 ring-teal-700' : 'border-slate-200'
            }`}
          >
            <div className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 shrink-0">
              <ResilientImage src={sp.avatar_url} alt={sp.full_name} className="w-full h-full object-cover" />
            </div>
            <div className="flex-1 min-w-0 space-y-1">
              <h3 className="text-sm font-bold text-slate-900">{sp.full_name}</h3>
              <p className="text-xs text-slate-500">
                {sp.specialty} · {sp.license_number}
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">{sp.bio}</p>
              <div className="pt-2 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 tabular-nums-fa">{formatToman(sp.fee_toman)}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSpec(sp.id);
                    setSelectedSlot(sp.availableSlots[0] || 'زمان هماهنگ‌شده');
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 cursor-pointer"
                >
                  انتخاب برای رزرو
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={handleBook} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-teal-700" />
          <h3 className="text-base font-bold text-slate-900">رزرو نوبت مشاوره تخصصی</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">زمان‌های در دسترس متخصص</label>
            <select
              value={selectedSlot}
              onChange={(e) => setSelectedSlot(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {(specialists.find((s) => s.id === selectedSpec)?.availableSlots || []).map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">تاریخ شمسی پیشنهادی</label>
            <input
              type="text"
              required
              value={dateJalali}
              onChange={(e) => setDateJalali(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">موضوع جلسه</label>
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="مثال: بررسی شروط ضمن عقد / ارزیابی ارتباط"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          ثبت نوبت و صدور فاکتور
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        <div className="p-5">
          <h3 className="text-base font-bold text-slate-900">فهرست جلسات مشاوره شما</h3>
        </div>
        {appointments.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">هنوز نوبت مشاوره‌ای رزرو نکرده‌اید.</div>
        ) : (
          appointments.map((a) => (
            <div key={a.id} className="p-5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900">
                  {a.specialist_name} · {a.specialty}
                </span>
                <span className="text-xs font-semibold text-teal-800">{a.status}</span>
              </div>
              <p className="text-xs text-slate-600">
                تاریخ: {a.scheduled_date_jalali} · ساعت: {a.slot_label} · موضوع: {a.topic}
              </p>
              {a.sessionReport && (
                <div className="p-3 mt-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                  <strong>خلاصه گزارش متخصص:</strong> {a.sessionReport}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function SupportAndPaymentsView({ onNotify }: { onNotify: (msg: string) => void }) {
  const [requests, setRequests] = useState<
    Array<{
      id: number;
      support_type: string;
      requested_amount_toman: number;
      approved_amount_toman: number;
      status: string;
      sponsor_name: string | null;
      reason: string;
      created_at: string;
    }>
  >([]);
  const [sponsors, setSponsors] = useState<
    Array<{ id: number; name: string; sponsor_type: string; categories: string[]; conditions_text: string }>
  >([]);
  const [payments, setPayments] = useState<
    Array<{
      id: number;
      invoice_number: string;
      title: string;
      amount_toman: number;
      status: string;
      gateway_ref: string | null;
      created_at: string;
    }>
  >([]);

  const [supportType, setSupportType] = useState('لوازم ضروری منزل');
  const [amount, setAmount] = useState(50000000);
  const [priority, setPriority] = useState('متوسط');
  const [reason, setReason] = useState('');

  async function load() {
    const [supRes, payRes] = await Promise.all([
      apiRequest<{ requests: typeof requests; sponsors: typeof sponsors }>('/support/my'),
      apiRequest<{ payments: typeof payments }>('/payments/my'),
    ]);
    setRequests(supRes.requests);
    setSponsors(supRes.sponsors);
    setPayments(payRes.payments);
  }

  useEffect(() => {
    load().catch(() => {});
  }, []);

  async function handleRequestSupport(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/support/request', {
        method: 'POST',
        body: { supportType, requestedAmountToman: amount, priority, reason },
      });
      setReason('');
      onNotify(res.message);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'خطا در ثبت درخواست حمایت');
    }
  }

  async function handlePay(id: number) {
    try {
      const res = await apiRequest<{ message: string; gatewayRef: string }>(`/payments/${id}/pay`, {
        method: 'POST',
      });
      onNotify(`${res.message} (کد پیگیری: ${res.gatewayRef})`);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'خطا در پرداخت');
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleRequestSupport} className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">ثبت درخواست حمایت اقتصادی زوجین</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">نوع حمایت</label>
              <select
                value={supportType}
                onChange={(e) => setSupportType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="لوازم ضروری منزل">لوازم ضروری منزل</option>
                <option value="ودیعه مسکن">ودیعه مسکن</option>
                <option value="یارانه جلسات مشاوره">یارانه جلسات مشاوره</option>
                <option value="وام اشتغال زوجین">وام اشتغال زوجین</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">مبلغ درخواستی (تومان)</label>
              <input
                type="number"
                required
                min={100000}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">اولویت نیاز</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="عادی">عادی</option>
                <option value="متوسط">متوسط</option>
                <option value="فوری">فوری</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">شرح وضعیت اقتصادی و مستندات</label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="وضعیت اشتغال، مسکن و نیاز حمایتی خود را با شفافیت توضیح دهید..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            ارسال درخواست برای بررسی مددکاری
          </button>
        </form>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-900">حامیان مالی و خیرین ثبت‌شده</h3>
          <div className="divide-y divide-slate-200">
            {sponsors.map((sp) => (
              <div key={sp.id} className="py-3 space-y-1">
                <p className="text-sm font-bold text-slate-900">{sp.name}</p>
                <p className="text-xs text-slate-500">
                  {sp.sponsor_type} · {sp.categories.join('، ')}
                </p>
                <p className="text-xs text-slate-600">{sp.conditions_text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Support requests history */}
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        <div className="p-5">
          <h3 className="text-base font-bold text-slate-900">سوابق درخواست‌های حمایت اقتصادی</h3>
        </div>
        {requests.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">درخواستی ثبت نشده است.</div>
        ) : (
          requests.map((r) => (
            <div key={r.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {r.support_type} · {formatToman(r.requested_amount_toman)}
                </p>
                <p className="text-xs text-slate-500">
                  {formatJalaliDate(r.created_at)} {r.sponsor_name ? `· حامی: ${r.sponsor_name}` : ''}
                </p>
              </div>
              <div className="text-xs font-semibold text-teal-800 tabular-nums-fa">
                {r.status}
                {r.approved_amount_toman > 0 ? ` (${formatToman(r.approved_amount_toman)})` : ''}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Payments & Invoices */}
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        <div className="p-5 flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-teal-700" />
          <h3 className="text-base font-bold text-slate-900">فاکتورها و پرداخت‌های خدمات تخصصی</h3>
        </div>
        {payments.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">فاکتوری ثبت نشده است.</div>
        ) : (
          payments.map((p) => (
            <div key={p.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900">{p.title}</p>
                <p className="text-xs text-slate-500 font-mono-tabular">
                  شماره فاکتور: {p.invoice_number} · {formatToman(p.amount_toman)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className={`text-xs font-semibold ${p.status === 'پرداخت شده' ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {p.status}
                  {p.gateway_ref ? ` (${p.gateway_ref})` : ''}
                </span>
                {p.status !== 'پرداخت شده' && (
                  <button
                    type="button"
                    onClick={() => handlePay(p.id)}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    پرداخت آزمایشی امن
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function FollowUpAndCrisisView({ onNotify }: { onNotify: (msg: string) => void }) {
  const [followups, setFollowups] = useState<
    Array<{ id: number; milestone_label: string; satisfaction_score: number; challenges: string; submitted_at: string }>
  >([]);
  const [alerts, setAlerts] = useState<
    Array<{
      id: number;
      severity: string;
      category: string;
      description: string;
      auto_referral_target: string;
      safety_protocol_active: number;
      status: string;
      created_at: string;
    }>
  >([]);

  const [milestone, setMilestone] = useState('ماه اول پس از ازدواج');
  const [satisfaction, setSatisfaction] = useState(8);
  const [challenges, setChallenges] = useState('');
  const [needsHelp, setNeedsHelp] = useState(false);

  const [severity, setSeverity] = useState('نارنجی');
  const [category, setCategory] = useState('تعارض و اختلاف شدید ارتباطی');
  const [crisisDesc, setCrisisDesc] = useState('');
  const [privateSafetyMode, setPrivateSafetyMode] = useState(true);

  async function load() {
    const [fRes, cRes] = await Promise.all([
      apiRequest<{ followups: typeof followups }>('/followups'),
      apiRequest<{ alerts: typeof alerts }>('/crisis'),
    ]);
    setFollowups(fRes.followups);
    setAlerts(cRes.alerts);
  }

  useEffect(() => {
    load().catch(() => {});
  }, []);

  async function handleFollowup(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/followups', {
        method: 'POST',
        body: { milestoneLabel: milestone, satisfactionScore: satisfaction, challenges, needsHelp },
      });
      setChallenges('');
      onNotify(res.message);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'خطا در ثبت پیگیری');
    }
  }

  async function handleCrisis(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string; autoReferralTarget: string }>('/crisis', {
        method: 'POST',
        body: { severity, category, description: crisisDesc, privateSafetyMode },
      });
      setCrisisDesc('');
      onNotify(`${res.message} — ارجاع: ${res.autoReferralTarget}`);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'خطا در ثبت گزارش بحران');
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleFollowup} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">نظرسنجی و پیگیری پنج‌ساله</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">دوره پیگیری</label>
              <select
                value={milestone}
                onChange={(e) => setMilestone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="ماه اول پس از ازدواج">ماه اول پس از ازدواج</option>
                <option value="ماه سوم پس از ازدواج">ماه سوم پس از ازدواج</option>
                <option value="ماه ششم پس از ازدواج">ماه ششم پس از ازدواج</option>
                <option value="سال اول زندگی مشترک">سال اول زندگی مشترک</option>
                <option value="سال سوم زندگی مشترک">سال سوم زندگی مشترک</option>
                <option value="سال پنجم زندگی مشترک">سال پنجم زندگی مشترک</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                میزان رضایت از زندگی مشترک ({toPersianDigits(satisfaction)} از ۱۰)
              </label>
              <input
                type="range"
                min={1}
                max={10}
                value={satisfaction}
                onChange={(e) => setSatisfaction(Number(e.target.value))}
                className="w-full accent-teal-700 mt-2"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">چالش‌ها، نیازها یا نکات قابل بررسی</label>
            <textarea
              rows={3}
              value={challenges}
              onChange={(e) => setChallenges(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={needsHelp}
              onChange={(e) => setNeedsHelp(e.target.checked)}
              className="rounded border-slate-300 text-teal-700"
            />
            <span>درخواست دریافت راهنمایی یا تماس از طرف مشاور پیگیری دارم</span>
          </label>
          <button
            type="submit"
            className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            ثبت گزارش دوره‌ای
          </button>
        </form>

        <form onSubmit={handleCrisis} className="bg-white border border-rose-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-rose-800">
            <ShieldAlert className="w-5 h-5" />
            <h2 className="text-lg font-bold">اعلام وضعیت بحرانی و پروتکل ایمنی</h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            اولویت مطلق سامانه حفظ امنیت و حقوق فرد آسیب‌دیده است. گزارش‌های خشونت یا اعتیاد به صورت کاملاً خصوصی و
            فوری به مراکز تخصصی و قانونی ارجاع داده می‌شوند.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">سطح خطر</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="سبز">سبز (پایش عادی)</option>
                <option value="زرد">زرد (تنش قابل مدیریت)</option>
                <option value="نارنجی">نارنجی (نیاز به مداخله تخصصی)</option>
                <option value="قرمز">قرمز (اضطراری / خطر فوری)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">نوع بحران</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="تعارض و اختلاف شدید ارتباطی">تعارض و اختلاف شدید ارتباطی</option>
                <option value="خشونت خانگی یا تهدید ایمنی">خشونت خانگی یا تهدید ایمنی</option>
                <option value="اعتیاد یا رفتار پرخطر">اعتیاد یا رفتار پرخطر</option>
                <option value="بحران حقوقی یا مالی شدید">بحران حقوقی یا مالی شدید</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">شرح محرمانه وضعیت</label>
            <textarea
              rows={3}
              required
              value={crisisDesc}
              onChange={(e) => setCrisisDesc(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={privateSafetyMode}
              onChange={(e) => setPrivateSafetyMode(e.target.checked)}
              className="rounded border-slate-300 text-rose-700"
            />
            <span>فعال‌سازی پروتکل ایمنی خصوصی (عدم نمایش این گزارش در پرونده مشترک زوج)</span>
          </label>

          <button
            type="submit"
            className="px-5 py-2.5 bg-rose-700 hover:bg-rose-800 text-white text-sm font-semibold rounded-lg flex items-center gap-2 cursor-pointer"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>ثبت فوری و فعال‌سازی ارجاع</span>
          </button>
        </form>
      </div>

      {alerts.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          <div className="p-5">
            <h3 className="text-base font-bold text-slate-900">پرونده‌های بحران ثبت‌شده و ارجاعات</h3>
          </div>
          {alerts.map((al) => {
            const meta = getRiskMeta(al.severity);
            return (
              <div key={al.id} className="p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-xs font-bold px-2.5 py-1 rounded border ${meta.surfaceClass} ${meta.textClass}`}>
                    {meta.label}
                  </span>
                  <span className="text-xs text-slate-500">
                    {formatJalaliDate(al.created_at)} · وضعیت: {al.status}
                  </span>
                </div>
                <p className="text-sm font-semibold text-slate-900">{al.category}</p>
                <p className="text-xs text-teal-800 font-medium">ارجاع خودکار: {al.auto_referral_target}</p>
              </div>
            );
          })}
        </div>
      )}

      {followups.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          <div className="p-5">
            <h3 className="text-base font-bold text-slate-900">تاریخچه نظرسنجی‌های پنج‌ساله</h3>
          </div>
          {followups.map((f) => (
            <div key={f.id} className="p-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-slate-900">{f.milestone_label}</p>
                <p className="text-xs text-slate-600 mt-0.5">{f.challenges || 'بدون چالش خاص'}</p>
              </div>
              <span className="text-sm font-bold text-teal-800 tabular-nums-fa">
                امتیاز رضایت: {toPersianDigits(f.satisfaction_score)} / ۱۰
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProfileNotificationsComplaintsView({
  user,
  onNotify,
  onUserUpdated,
}: {
  user: AuthUser;
  onNotify: (msg: string) => void;
  onUserUpdated: () => void;
}) {
  const [fullName, setFullName] = useState(user.fullName || '');
  const [age, setAge] = useState<string>(user.age ? String(user.age) : '');
  const [education, setEducation] = useState(user.education || '');
  const [city, setCity] = useState(user.city || '');
  const [occupation, setOccupation] = useState(user.occupation || '');

  const [notifications, setNotifications] = useState<
    Array<{ id: number; title: string; body: string; category: string; is_read: number; created_at: string }>
  >([]);
  const [complaints, setComplaints] = useState<
    Array<{ id: number; target_type: string; subject: string; details: string; status: string; admin_response: string; created_at: string }>
  >([]);

  const [targetType, setTargetType] = useState('خدمات سامانه');
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');

  async function load() {
    const [nRes, cRes] = await Promise.all([
      apiRequest<{ notifications: typeof notifications }>('/notifications'),
      apiRequest<{ complaints: typeof complaints }>('/complaints'),
    ]);
    setNotifications(nRes.notifications);
    setComplaints(cRes.complaints);
  }

  useEffect(() => {
    load().catch(() => {});
  }, []);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/users/profile', {
        method: 'PUT',
        body: { fullName, age: age ? Number(age) : null, education, city, occupation },
      });
      onNotify(res.message);
      onUserUpdated();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'خطا در ذخیره پروفایل');
    }
  }

  async function markRead(id: number) {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    await load();
  }

  async function handleComplaint(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/complaints', {
        method: 'POST',
        body: { targetType, subject, details },
      });
      setSubject('');
      setDetails('');
      onNotify(res.message);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'خطا در ثبت شکایت');
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSaveProfile} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-bold text-slate-900">ویرایش نمایه شخصی</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">نام و نام خانوادگی</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">سن</label>
            <input
              type="number"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">تحصیلات</label>
            <input
              type="text"
              value={education}
              onChange={(e) => setEducation(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">شهر سکونت</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">شغل</label>
            <input
              type="text"
              value={occupation}
              onChange={(e) => setOccupation(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          ذخیره تغییرات نمایه
        </button>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          <div className="p-5 flex items-center gap-2">
            <Bell className="w-4 h-4 text-teal-700" />
            <h3 className="text-base font-bold text-slate-900">مرکز اعلان‌ها</h3>
          </div>
          {notifications.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">اعلان جدیدی وجود ندارد.</div>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="p-4 flex items-start justify-between gap-3">
                <div>
                  <p className={`text-sm ${n.is_read ? 'text-slate-700' : 'font-bold text-slate-900'}`}>{n.title}</p>
                  <p className="text-xs text-slate-600 mt-1">{n.body}</p>
                  <p className="text-[11px] text-slate-400 mt-1">{formatJalaliDate(n.created_at)}</p>
                </div>
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="text-xs text-teal-800 font-semibold shrink-0 cursor-pointer"
                  >
                    خوانده شد
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-900">ثبت شکایات و بازخورد</h3>
          <form onSubmit={handleComplaint} className="space-y-3">
            <select
              value={targetType}
              onChange={(e) => setTargetType(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="خدمات سامانه">خدمات و عملکرد سامانه</option>
              <option value="متخصص یا مشاور">عملکرد متخصص یا مشاور</option>
              <option value="امور مالی و حمایت">امور مالی و حمایت اقتصادی</option>
            </select>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="موضوع شکایت یا پیشنهاد"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <textarea
              rows={3}
              required
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="توضیحات دقیق..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              ارسال بازخورد
            </button>
          </form>

          {complaints.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              {complaints.map((c) => (
                <div key={c.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
                  <div className="flex justify-between font-bold text-slate-800">
                    <span>{c.subject}</span>
                    <span>{c.status}</span>
                  </div>
                  {c.admin_response && <p className="text-teal-800">پاسخ مدیریت: {c.admin_response}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
