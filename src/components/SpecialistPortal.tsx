import { useEffect, useState, type FormEvent } from 'react';
import { CalendarCheck, FileText, LogOut, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatToman, toPersianDigits } from '../lib/format';
import type { AuthUser } from '../types';

interface SpecialistWorkspaceData {
  specialist: { id: number; full_name: string; specialty: string; license_number: string; fee_toman: number } | null;
  appointments: Array<{
    id: number;
    client_name: string;
    client_mobile?: string;
    slot_label: string;
    scheduled_date_jalali: string;
    topic: string;
    status: string;
    fee_toman: number;
    sessionReport: string;
  }>;
  totalEarnedToman: number;
}

export function SpecialistPortal({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  const [data, setData] = useState<SpecialistWorkspaceData | null>(null);
  const [selectedApptId, setSelectedApptId] = useState<number>(0);
  const [reportText, setReportText] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    const res = await apiRequest<SpecialistWorkspaceData>('/specialist/workspace');
    setData(res);
  }

  useEffect(() => {
    load().catch(() => {});
  }, []);

  async function handleSubmitReport(e: FormEvent) {
    e.preventDefault();
    if (!selectedApptId) return;
    try {
      const res = await apiRequest<{ message: string }>(`/specialist/appointments/${selectedApptId}/report`, {
        method: 'POST',
        body: { reportText, status: 'برگزار شده' },
      });
      setNotice(res.message);
      setReportText('');
      setSelectedApptId(0);
      await load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'خطا در ثبت گزارش جلسه');
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900">پنل تخصصی مشاوران و پذیرش · {user.fullName}</h1>
          <p className="text-xs text-slate-500">
            {user.roleLabel} {data?.specialist ? `· ${data.specialist.specialty} (${data.specialist.license_number})` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-rose-700 bg-rose-50 rounded-lg hover:bg-rose-100 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>خروج امن</span>
        </button>
      </header>

      <main className="max-w-6xl mx-auto p-6 space-y-6">
        {notice && (
          <div className="p-3.5 bg-teal-50 border border-teal-200 text-teal-900 text-sm rounded-xl">{notice}</div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-500">تعداد جلسات ارجاع‌شده</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums-fa">
              {toPersianDigits(data?.appointments.length || 0)}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-500">حق‌الزحمه محاسبه‌شده جلسات برگزارشده</p>
            <p className="text-2xl font-extrabold text-teal-800 mt-1 tabular-nums-fa">
              {formatToman(data?.totalEarnedToman || 0)}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center gap-3">
            <ShieldCheck className="w-6 h-6 text-teal-700 shrink-0" />
            <p className="text-xs text-slate-600 leading-relaxed">
              دسترسی شما مطابق اصل حداقل دسترسی صرفاً به پرونده‌ها و نوبت‌های حوزه تخصصی خودتان محدود شده است.
            </p>
          </div>
        </div>

        {selectedApptId > 0 && (
          <form onSubmit={handleSubmitReport} className="bg-white border border-teal-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-teal-900">
              <FileText className="w-4 h-4" />
              <h2 className="text-base font-bold">ثبت گزارش محرمانه جلسه شماره {toPersianDigits(selectedApptId)}</h2>
            </div>
            <textarea
              rows={4}
              required
              value={reportText}
              onChange={(e) => setReportText(e.target.value)}
              placeholder="جمع‌بندی بالینی، نکات توافق، تکالیف زوج و پیشنهاد ارجاع..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
            />
            <div className="flex gap-3">
              <button
                type="submit"
                className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                ثبت رمزنگاری‌شده گزارش و اتمام جلسه
              </button>
              <button
                type="button"
                onClick={() => setSelectedApptId(0)}
                className="px-4 py-2 bg-slate-100 text-slate-700 text-sm rounded-lg cursor-pointer"
              >
                انصراف
              </button>
            </div>
          </form>
        )}

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          <div className="p-5 flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-teal-700" />
            <h2 className="text-base font-bold text-slate-900">جلسات مشاوره و ارجاع‌های تخصصی</h2>
          </div>
          {!data || data.appointments.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">هنوز نوبتی برای شما ثبت نشده است.</div>
          ) : (
            data.appointments.map((a) => (
              <div key={a.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-slate-900">
                    مراجع: {a.client_name} · موضوع: {a.topic}
                  </p>
                  <p className="text-xs text-slate-500">
                    {a.scheduled_date_jalali} · {a.slot_label} · تعرفه: {formatToman(a.fee_toman)} · وضعیت: {a.status}
                  </p>
                  {a.sessionReport && (
                    <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded p-2.5 mt-1">
                      گزارش ثبت‌شده: {a.sessionReport}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedApptId(a.id);
                    setReportText(a.sessionReport || '');
                  }}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shrink-0 cursor-pointer"
                >
                  {a.sessionReport ? 'ویرایش گزارش جلسه' : 'ثبت گزارش جلسه'}
                </button>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
