import { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, CalendarCheck, HeartHandshake, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatToman, toPersianDigits } from '../lib/format';
import type { AppRoute, SpecialistItem } from '../types';
import { ResilientImage } from './ResilientImage';

interface LandingPageProps {
  onNavigate: (route: AppRoute) => void;
}

interface PublicOverview {
  courses: Array<{
    id: number;
    title: string;
    description: string;
    instructor_name: string;
    duration_hours: number;
    is_core_12: number;
  }>;
  specialists: SpecialistItem[];
  stats: { dimensionsCount: number; casesCount: number };
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [overview, setOverview] = useState<PublicOverview | null>(null);

  useEffect(() => {
    apiRequest<PublicOverview>('/public/overview')
      .then(setOverview)
      .catch(() => {
        // Silent fallback so landing remains immediately available
      });
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            همراه ازدواج پایدار
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#stages" className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0">
              مسیر طرح
            </a>
            <a href="#assessments" className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0">
              ارزیابی هفت‌گانه
            </a>
            <a href="#education" className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0">
              آموزش و خانواده
            </a>
            <a href="#specialists" className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0">
              تیم متخصصان
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              ورود یا ثبت‌نام
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-xs font-semibold text-teal-800 tracking-wide">
                سامانه جامع مشاوره، آموزش و همراهی خانواده
              </p>
              <h1
                className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-slate-900 leading-tight"
                style={{ textWrap: 'balance' }}
              >
                همراهی علمی و انسانی از شناخت پیش از ازدواج تا پنج سال زندگی مشترک
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                «همراه ازدواج پایدار» ساختار کامل تشکیل پرونده، ارزیابی هفت‌گانه آمادگی، دوره ۱۲ جلسه‌ای زوجین،
                تدوین نقشه زندگی مشترک، آموزش خانواده‌ها، حمایت اقتصادی و پایش پنج‌ساله را در محیطی محرمانه یکپارچه می‌کند.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/register')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>آغاز مسیر و ثبت پرونده</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <a
                  href="#stages"
                  className="px-5 py-3 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  مرور مراحل طرح
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] lg:min-h-[380px] rounded-xl overflow-hidden border border-slate-200">
                <ResilientImage
                  src="/src/assets/images/hero_marriage_sanctuary_1795726653131.jpg"
                  alt="فضای آرام و استاندارد مشاوره خانواده همراه ازدواج پایدار"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 4-column summary strip below hero */}
          <div className="border-t border-slate-200 bg-slate-50/70">
            <div className="max-w-6xl mx-auto px-6 py-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums-fa">
                  {toPersianDigits(overview?.stats.dimensionsCount || 7)} حوزه
                </p>
                <p className="text-sm text-slate-600 mt-1">ارزیابی ساختاریافته آمادگی ازدواج</p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums-fa">۱۲ جلسه</p>
                <p className="text-sm text-slate-600 mt-1">دوره محوری مهارت‌های زندگی مشترک</p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums-fa">۶ بخش</p>
                <p className="text-sm text-slate-600 mt-1">آموزش تخصصی والدین و خانواده‌ها</p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums-fa">۵ سال</p>
                <p className="text-sm text-slate-600 mt-1">پایش دوره‌ای و مدیریت بحران خانواده</p>
              </div>
            </div>
          </div>
        </section>

        {/* Core Architecture Stages */}
        <section id="stages" className="max-w-6xl mx-auto px-6 py-16 space-y-12">
          <div className="max-w-2xl space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">معماری گام‌به‌گام مسیر ازدواج</h2>
            <p className="text-slate-600 leading-relaxed">
              هر پرونده بر اساس رضایت آگاهانه تشکیل می‌شود و با حفظ حریم داده‌های فردی، زوجین و خانواده‌ها را در
              پنج مرحله کلیدی هدایت می‌کند.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 divide-y divide-slate-200 border-y border-slate-200 bg-white rounded-xl px-6">
              {[
                {
                  num: '۰۱.',
                  title: 'پذیرش و تشکیل پرونده با ذخیره موقت',
                  desc: 'تکمیل اطلاعات پایه، تعیین هدف مراجعه و ثبت رضایت‌نامه آگاهانه با امکان ذخیره پیش‌نویس در هر مرحله.',
                },
                {
                  num: '۰۲.',
                  title: 'ارزیابی هفت‌گانه آمادگی و تحلیل راهنما',
                  desc: 'بررسی ابعاد روانی، ارتباطی، ارزشی، مالی، خانوادگی، سلامت و حقوقی با طبقه‌بندی کمکی چهارسطحی.',
                },
                {
                  num: '۰۳.',
                  title: 'شناخت زوج و نقشه زندگی مشترک (Life Plan)',
                  desc: 'اتصال با کد دعوت اختصاصی، ثبت جلسات گفتگو و تدوین سند توافقات مسکن، شغل، اقتصاد و فرزندآوری با خروجی قابل چاپ.',
                },
                {
                  num: '۰۴.',
                  title: 'آموزش ۱۲ جلسه‌ای زوجین و ۶ بخش خانواده‌ها',
                  desc: 'یادگیری تعاملی همراه با آزمون پایان هر جلسه، گواهی‌نامه معتبر و توانمندسازی والدین برای حمایت سالم.',
                },
                {
                  num: '۰۵.',
                  title: 'حمایت اقتصادی، پیگیری پنج‌ساله و مدیریت بحران',
                  desc: 'تخصیص شفاف خیرین، نظرسنجی‌های دوره‌ای تا پنج سال و پروتکل ارجاع فوری و محرمانه در شرایط بحران.',
                },
              ].map((step) => (
                <div key={step.num} className="py-5 flex gap-4 items-start">
                  <span className="text-base font-bold text-teal-700 tabular-nums-fa shrink-0 pt-0.5">{step.num}</span>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{step.title}</h3>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-xl overflow-hidden border border-slate-200 aspect-[4/3]">
                <ResilientImage
                  src="/src/assets/images/module_couple_dialogue_1795726653791.jpg"
                  alt="ابزار گفتگوی زوج و تدوین نقشه زندگی مشترک"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <div className="flex items-center gap-2 text-teal-800 font-semibold text-sm">
                  <ShieldCheck className="w-4 h-4" />
                  <span>تفکیک محرمانگی پرونده فردی و مشترک</span>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  در پرونده مشترک زوج، هر یک از طرفین تنها توافقات مشترک و دیدگاه‌های خود را مشاهده می‌کند؛ پاسخ‌های
                  خصوصی روانشناختی، پزشکی یا مالی بدون رضایت صریح برای هیچ فرد دیگری نمایش داده نمی‌شود.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Assessments & Family Education */}
        <section id="assessments" className="bg-white border-y border-slate-200">
          <div className="max-w-6xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5">
              <div className="rounded-xl overflow-hidden border border-slate-200 aspect-[4/3]">
                <ResilientImage
                  src="/src/assets/images/module_family_harmony_1795726654172.jpg"
                  alt="هم‌افزایی و آموزش خانواده‌های طرفین"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div id="education" className="lg:col-span-7 space-y-6">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
                ارزیابی هفت‌گانه و آموزش هم‌زمان زوجین و خانواده‌ها
              </h2>
              <p className="text-slate-600 leading-relaxed">
                بسیاری از تنش‌های سال‌های نخست ازدواج ریشه در ابهام‌های پیش از عقد یا مرزهای نامشخص با خانواده‌های مبدأ
                دارد. در این سامانه ارزیابی‌های علمی با آموزش کاربردی پیوند می‌خورند.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
                <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                    <BookOpen className="w-4 h-4 text-teal-700" />
                    <span>دوره ۱۲ جلسه‌ای و آزمون آنلاین</span>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    محتوای ساختاریافته شامل خودشناسی، حل تعارض، بودجه‌بندی، شروط ضمن عقد و صدور گواهی پایان دوره.
                  </p>
                </div>
                <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                    <CalendarCheck className="w-4 h-4 text-teal-700" />
                    <span>پایش ۵ ساله و مداخله پیشگیرانه</span>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    نظرسنجی‌های دوره‌ای پس از ازدواج، ارجاع هوشمند به متخصصان و پروتکل ایمنی ویژه شرایط بحرانی.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Verified Specialists Preview */}
        <section id="specialists" className="max-w-6xl mx-auto px-6 py-16 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">متخصصان و مشاوران دارای مجوز</h2>
              <p className="text-slate-600 mt-2">
                ارائه خدمات تخصصی روانشناسی، حقوقی، سلامت و مددکاری تنها توسط افراد دارای پروانه معتبر انجام می‌شود.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="px-4 py-2 text-sm font-semibold text-teal-800 border border-teal-700 rounded-lg hover:bg-teal-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              رزرو نوبت پس از ثبت‌نام
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {(overview?.specialists || []).slice(0, 4).map((sp) => (
              <div
                key={sp.id}
                className="bg-white border border-slate-200 rounded-xl p-6 flex items-start gap-5"
              >
                <div className="w-20 h-20 rounded-xl overflow-hidden border border-slate-200 shrink-0">
                  <ResilientImage
                    src={sp.avatar_url}
                    alt={sp.full_name}
                    className="w-full h-full object-cover"
                    fallbackTitle={sp.full_name}
                  />
                </div>
                <div className="space-y-1.5 min-w-0">
                  <h3 className="text-base font-bold text-slate-900">{sp.full_name}</h3>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                    <span>{sp.specialty}</span>
                    <span aria-hidden="true">·</span>
                    <span>{sp.license_number}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums-fa font-medium text-slate-700">{formatToman(sp.fee_toman)}</span>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed pt-1">{sp.bio}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-slate-200">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-sm text-slate-600">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <HeartHandshake className="w-4 h-4 text-teal-700" />
              <span>همراه ازدواج پایدار</span>
            </div>
            <p className="text-xs text-slate-500">
              تمامی داده‌های روان‌شناختی، پزشکی و مالی با رمزنگاری استاندارد و بر اساس رضایت آگاهانه پردازش می‌شوند.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-500">
            <span>تلفن پشتیبانی: ۰۲۱-۸۸۹۰۱۲۳۴</span>
            <span aria-hidden="true">·</span>
            <span>پست الکترونیک: support@hamrah-ezdevaj.ir</span>
            <span aria-hidden="true">·</span>
            <span>واحد مالی: تومان · تقویم: هجری شمسی</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
