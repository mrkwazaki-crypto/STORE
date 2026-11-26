import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, FileText, Printer, Users } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatJalaliDate, toPersianDigits } from '../../lib/format';
import type { LifePlanTopic } from '../../types';

interface CoupleData {
  coupleCase: {
    id: number;
    case_code: string;
    invite_code: string;
    partner_a_name: string;
    partner_b_name: string | null;
    proposed_marriage_date: string;
    status: string;
  } | null;
  sessions: Array<{
    id: number;
    title: string;
    topics: string;
    agreements: string;
    action_items: string;
    session_date: string;
  }>;
}

export function CoupleRecognitionView({ onNotify }: { onNotify: (msg: string) => void }) {
  const [data, setData] = useState<CoupleData | null>(null);
  const [proposedDate, setProposedDate] = useState('۱۴۰۶/۰۲/۱۵');
  const [consentShared, setConsentShared] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [copied, setCopied] = useState(false);

  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionTopics, setSessionTopics] = useState('');
  const [sessionAgreements, setSessionAgreements] = useState('');
  const [sessionActions, setSessionActions] = useState('');

  async function load() {
    const res = await apiRequest<CoupleData>('/couple');
    setData(res);
  }

  useEffect(() => {
    load().catch(() => {});
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/couple/create', {
        method: 'POST',
        body: { proposedMarriageDate: proposedDate, consentShared },
      });
      onNotify(res.message);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'خطا در ایجاد پرونده زوج');
    }
  }

  async function handleJoin(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/couple/join', {
        method: 'POST',
        body: { inviteCode: inviteInput, consentShared },
      });
      onNotify(res.message);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'خطا در پیوستن به پرونده زوج');
    }
  }

  async function handleAddSession(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/couple/sessions', {
        method: 'POST',
        body: {
          title: sessionTitle,
          topics: sessionTopics,
          agreements: sessionAgreements,
          actionItems: sessionActions,
        },
      });
      setSessionTitle('');
      setSessionTopics('');
      setSessionAgreements('');
      setSessionActions('');
      onNotify(res.message);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'خطا در ثبت جلسه آشنایی');
    }
  }

  function copyInvite(code: string) {
    navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (!data) {
    return <div className="p-6 text-sm text-slate-500">در حال بارگذاری اطلاعات پرونده زوج...</div>;
  }

  if (!data.coupleCase) {
    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
          <h2 className="text-lg font-bold text-slate-900">شناخت زوج و تشکیل پرونده مشترک</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            با رضایت مشترک دو طرف، پرونده آشنایی فعال می‌شود. هر کاربر صرفاً توافقات مشترک و دیدگاه‌های خود را
            می‌بیند و اطلاعات خصوصی فردی بدون رضایت او محرمانه می‌ماند.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">ایجاد پرونده زوج جدید و دریافت کد دعوت</h3>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">تاریخ پیشنهادی ازدواج (هجری شمسی)</label>
              <input
                type="text"
                value={proposedDate}
                onChange={(e) => setProposedDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={consentShared}
                onChange={(e) => setConsentShared(e.target.checked)}
                className="mt-1 rounded border-slate-300 text-teal-700"
              />
              <span>با ایجاد فضای گفتگوی مشترک و اشتراک‌گذاری توافقات با طرف مقابل موافقم.</span>
            </label>
            <button
              type="submit"
              className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              ایجاد پرونده و دریافت کد دعوت
            </button>
          </form>

          <form onSubmit={handleJoin} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">پیوستن به پرونده زوج با کد دعوت</h3>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">کد دعوت دریافتی از طرف مقابل</label>
              <input
                type="text"
                dir="ltr"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="CPL-XXXXXX"
                className="w-full px-3.5 py-2 text-sm text-left font-mono-tabular border border-slate-300 rounded-lg"
              />
            </div>
            <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={consentShared}
                onChange={(e) => setConsentShared(e.target.checked)}
                className="mt-1 rounded border-slate-300 text-teal-700"
              />
              <span>رضایت آگاهانه خود را برای پیوستن به این پرونده مشترک تایید می‌کنم.</span>
            </label>
            <button
              type="submit"
              className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              اتصال به پرونده زوج
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Users className="w-4 h-4 text-teal-700" />
            <span>کد پرونده: <strong className="font-mono-tabular text-slate-800">{data.coupleCase.case_code}</strong></span>
            <span aria-hidden="true">·</span>
            <span>{data.coupleCase.status}</span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">
            {data.coupleCase.partner_a_name} و {data.coupleCase.partner_b_name || 'در انتظار پیوستن طرف مقابل'}
          </h2>
          <p className="text-xs text-slate-500">
            تاریخ پیشنهادی ازدواج: {data.coupleCase.proposed_marriage_date || 'تعیین نشده'}
          </p>
        </div>

        <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5">
          <div>
            <p className="text-xs text-slate-500">کد دعوت طرف مقابل</p>
            <p className="text-sm font-bold font-mono-tabular text-slate-900">{data.coupleCase.invite_code}</p>
          </div>
          <button
            type="button"
            onClick={() => copyInvite(data.coupleCase!.invite_code)}
            className="p-2 text-slate-600 hover:text-teal-800 cursor-pointer"
            aria-label="کپی کد دعوت"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <form onSubmit={handleAddSession} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="text-base font-bold text-slate-900">ثبت جلسه آشنایی و گفتگوی مشترک</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">عنوان جلسه</label>
            <input
              type="text"
              required
              value={sessionTitle}
              onChange={(e) => setSessionTitle(e.target.value)}
              placeholder="مثال: گفتگوی سوم — شفافیت مالی و مسکن"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">محورهای مطرح‌شده</label>
            <input
              type="text"
              required
              value={sessionTopics}
              onChange={(e) => setSessionTopics(e.target.value)}
              placeholder="مدیریت درآمد، تعهدات قبلی، محل سکونت"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">توافقات حاصل‌شده</label>
            <textarea
              rows={2}
              value={sessionAgreements}
              onChange={(e) => setSessionAgreements(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">وظایف و پیگیری جلسه بعد</label>
            <textarea
              rows={2}
              value={sessionActions}
              onChange={(e) => setSessionActions(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          ثبت جلسه در پرونده زوج
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        <div className="p-5 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">تاریخچه جلسات شناخت زوج</h3>
          <span className="text-xs text-slate-500 tabular-nums-fa">{toPersianDigits(data.sessions.length)} جلسه ثبت‌شده</span>
        </div>
        {data.sessions.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">هنوز جلسه‌ای ثبت نشده است. اولین گفتگوی مشترک را ثبت کنید.</div>
        ) : (
          data.sessions.map((s) => (
            <div key={s.id} className="p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-slate-900">{s.title}</h4>
                <span className="text-xs text-slate-500">{formatJalaliDate(s.session_date)}</span>
              </div>
              <p className="text-xs text-slate-600">محورها: {s.topics}</p>
              {s.agreements && <p className="text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg p-3">توافقات: {s.agreements}</p>}
              {s.action_items && <p className="text-xs text-slate-600">پیگیری‌ها: {s.action_items}</p>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function LifePlanView({ onNotify }: { onNotify: (msg: string) => void }) {
  const [items, setItems] = useState<LifePlanTopic[]>([]);
  const [roleSide, setRoleSide] = useState<'a' | 'b'>('a');
  const [caseCode, setCaseCode] = useState<string | null>(null);
  const [legalNotice, setLegalNotice] = useState('');
  const [editing, setEditing] = useState<Record<string, { viewText: string; agreementPercent: number; disagreementNote: string; finalDecision: string }>>({});

  async function load() {
    const res = await apiRequest<{
      coupleCase: { case_code: string } | null;
      roleSide?: 'a' | 'b';
      items: LifePlanTopic[];
      legalNotice?: string;
    }>('/life-plan');
    setCaseCode(res.coupleCase?.case_code || null);
    if (res.roleSide) setRoleSide(res.roleSide);
    if (res.legalNotice) setLegalNotice(res.legalNotice);
    setItems(res.items);

    const nextEdit: typeof editing = {};
    res.items.forEach((it) => {
      nextEdit[it.topic_key] = {
        viewText: (res.roleSide === 'b' ? it.partner_b_view : it.partner_a_view) || '',
        agreementPercent: it.agreement_percent,
        disagreementNote: it.disagreement_note || '',
        finalDecision: it.final_decision || '',
      };
    });
    setEditing(nextEdit);
  }

  useEffect(() => {
    load().catch(() => {});
  }, []);

  async function handleSave(topicKey: string) {
    const payload = editing[topicKey];
    if (!payload) return;
    try {
      const res = await apiRequest<{ message: string }>(`/life-plan/${topicKey}`, {
        method: 'PUT',
        body: payload,
      });
      onNotify(res.message);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'خطا در ذخیره نقشه زندگی');
    }
  }

  if (!caseCode) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
        <h2 className="text-lg font-bold text-slate-900">نقشه زندگی مشترک (Life Plan)</h2>
        <p className="text-sm text-slate-600">
          برای استفاده از نقشه زندگی مشترک، ابتدا از بخش «شناخت زوج» پرونده مشترک خود را ایجاد کنید یا به پرونده طرف مقابل بپیوندید.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <FileText className="w-4 h-4 text-teal-700" />
            <span>سند توافق راهنما · کد پرونده <strong className="font-mono-tabular">{caseCode}</strong></span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">نقشه زندگی مشترک زوجین</h2>
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 inline-block mt-1">
            {legalNotice}
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>چاپ / دریافت نسخه PDF</span>
        </button>
      </div>

      <div className="space-y-4">
        {items.map((item) => {
          const form = editing[item.topic_key] || {
            viewText: '',
            agreementPercent: item.agreement_percent,
            disagreementNote: '',
            finalDecision: '',
          };
          return (
            <div key={item.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">{item.topic_label}</h3>
                <span className="text-sm font-bold text-teal-800 tabular-nums-fa">
                  میزان توافق: {toPersianDigits(form.agreementPercent)}٪
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="text-xs font-semibold text-slate-500 mb-1">دیدگاه نفر اول</p>
                  <p className="text-slate-800">{item.partner_a_view || 'هنوز ثبت نشده است'}</p>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="text-xs font-semibold text-slate-500 mb-1">دیدگاه نفر دوم</p>
                  <p className="text-slate-800">{item.partner_b_view || 'هنوز ثبت نشده است'}</p>
                </div>
              </div>

              <div className="no-print grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    دیدگاه شما ({roleSide === 'a' ? 'نفر اول' : 'نفر دوم'})
                  </label>
                  <textarea
                    rows={2}
                    value={form.viewText}
                    onChange={(e) =>
                      setEditing((prev) => ({
                        ...prev,
                        [item.topic_key]: { ...form, viewText: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    درصد توافق فعلی ({toPersianDigits(form.agreementPercent)}٪)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={form.agreementPercent}
                    onChange={(e) =>
                      setEditing((prev) => ({
                        ...prev,
                        [item.topic_key]: { ...form, agreementPercent: Number(e.target.value) },
                      }))
                    }
                    className="w-full accent-teal-700"
                  />
                  <input
                    type="text"
                    placeholder="نکته اختلاف یا ابهام (در صورت وجود)"
                    value={form.disagreementNote}
                    onChange={(e) =>
                      setEditing((prev) => ({
                        ...prev,
                        [item.topic_key]: { ...form, disagreementNote: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg mt-2"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                <div className="flex-1 space-y-1">
                  <label className="block text-xs font-medium text-slate-700">تصمیم نهایی مشترک</label>
                  <input
                    type="text"
                    value={form.finalDecision}
                    onChange={(e) =>
                      setEditing((prev) => ({
                        ...prev,
                        [item.topic_key]: { ...form, finalDecision: e.target.value },
                      }))
                    }
                    placeholder="جمع‌بندی توافق‌شده در این محور"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleSave(item.topic_key)}
                  className="no-print px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ذخیره توافق این محور
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const FAMILY_TRAINING_PARTS = [
  'بخش ۱: نقش حمایتی والدین بدون تصاحب تصمیم‌گیری زوج',
  'بخش ۲: مرزهای مالی و شفافیت در کمک‌های اقتصادی خانواده',
  'بخش ۳: آداب میزبانی و تعادل معاشرت بین دو خانواده',
  'بخش ۴: مدیریت سوءتفاهم‌های بین‌نسلی در سال اول ازدواج',
  'بخش ۵: حمایت عاطفی در دوران بحران یا فشار شغلی زوج',
  'بخش ۶: احترام به حریم خصوصی و رازداری خانوادگی',
];

export function FamilyManagementView({ onNotify }: { onNotify: (msg: string) => void }) {
  const [profiles, setProfiles] = useState<
    Array<{
      id: number;
      relation_side: string;
      parent_names: string;
      contact_phone: string;
      emotional_support_score: number;
      financial_support_score: number;
      completedModules: number[];
      notes: string;
    }>
  >([]);
  const [relationSide, setRelationSide] = useState('خانواده عروس');
  const [parentNames, setParentNames] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [emotionalScore, setEmotionalScore] = useState(80);
  const [financialScore, setFinancialScore] = useState(60);
  const [notes, setNotes] = useState('');
  const [consentGiven, setConsentGiven] = useState(false);

  async function load() {
    const res = await apiRequest<{ familyProfiles: typeof profiles }>('/family');
    setProfiles(res.familyProfiles);
  }

  useEffect(() => {
    load().catch(() => {});
  }, []);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/family', {
        method: 'POST',
        body: {
          relationSide,
          parentNames,
          contactPhone,
          emotionalSupportScore: emotionalScore,
          financialSupportScore: financialScore,
          notes,
          consentGiven,
        },
      });
      setParentNames('');
      setContactPhone('');
      setNotes('');
      onNotify(res.message);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'خطا در ثبت اطلاعات خانواده');
    }
  }

  async function completeModule(profileId: number, idx: number) {
    try {
      await apiRequest(`/family/${profileId}/complete-module`, {
        method: 'POST',
        body: { moduleIndex: idx },
      });
      onNotify('بخش آموزشی خانواده تکمیل شد.');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'خطا در ثبت پیشرفت');
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleAdd} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-bold text-slate-900">ثبت پروفایل خانواده‌ها و ارزیابی حمایت</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">نسبت خانوادگی</label>
            <select
              value={relationSide}
              onChange={(e) => setRelationSide(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="خانواده عروس">خانواده عروس</option>
              <option value="خانواده داماد">خانواده داماد</option>
              <option value="بستگان حامی نزدیک">بستگان حامی نزدیک</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">نام والدین یا سرپرست</label>
            <input
              type="text"
              required
              value={parentNames}
              onChange={(e) => setParentNames(e.target.value)}
              placeholder="مثال: آقای علیرضا و خانم زهرا کریمی"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">شماره تماس هماهنگی</label>
            <input
              type="tel"
              required
              dir="ltr"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="09120000000"
              className="w-full px-3 py-2 text-sm text-left border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              ارزیابی حمایت عاطفی خانواده ({toPersianDigits(emotionalScore)}٪)
            </label>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={emotionalScore}
              onChange={(e) => setEmotionalScore(Number(e.target.value))}
              className="w-full accent-teal-700"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              ارزیابی آمادگی حمایت مالی خانواده ({toPersianDigits(financialScore)}٪)
            </label>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={financialScore}
              onChange={(e) => setFinancialScore(Number(e.target.value))}
              className="w-full accent-teal-700"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={consentGiven}
            onChange={(e) => setConsentGiven(e.target.checked)}
            className="mt-1 rounded border-slate-300 text-teal-700"
          />
          <span>اطلاعات خانواده با اطلاع و رضایت آگاهانه ایشان جهت شرکت در دوره ۶ قسمتی ثبت می‌شود.</span>
        </label>

        <button
          type="submit"
          className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          ثبت پروفایل خانواده
        </button>
      </form>

      {profiles.map((fp) => (
        <div key={fp.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs text-slate-500">{fp.relation_side}</span>
              <h3 className="text-base font-bold text-slate-900">{fp.parent_names}</h3>
            </div>
            <div className="text-xs text-slate-600 flex items-center gap-3 tabular-nums-fa">
              <span>حمایت عاطفی: {toPersianDigits(fp.emotional_support_score)}٪</span>
              <span aria-hidden="true">·</span>
              <span>حمایت مالی: {toPersianDigits(fp.financial_support_score)}٪</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-teal-800">
                آموزش: {toPersianDigits(fp.completedModules.length)} از ۶ بخش
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {FAMILY_TRAINING_PARTS.map((title, idx) => {
              const done = fp.completedModules.includes(idx);
              return (
                <button
                  key={title}
                  type="button"
                  onClick={() => completeModule(fp.id, idx)}
                  className={`p-3 rounded-lg border text-right text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                    done
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{title}</span>
                  <span className="shrink-0">{done ? 'تکمیل شد' : 'ثبت اتمام'}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
