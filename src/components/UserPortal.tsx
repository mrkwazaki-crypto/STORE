import { useEffect, useState, type FormEvent } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Compass,
  FileCheck2,
  HeartHandshake,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldAlert,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { getRiskMeta, toPersianDigits } from '../lib/format';
import type { AssessmentDimension, AuthUser, CourseItem } from '../types';
import { CoupleRecognitionView, FamilyManagementView, LifePlanView } from './portal/LifeAndCoupleViews';
import {
  FollowUpAndCrisisView,
  ProfileNotificationsComplaintsView,
  SpecialistsAndBookingView,
  SupportAndPaymentsView,
} from './portal/ServicesAndCrisisViews';

type PortalTab =
  | 'dashboard'
  | 'intake'
  | 'assessments'
  | 'courses'
  | 'couple'
  | 'lifeplan'
  | 'family'
  | 'specialists'
  | 'support'
  | 'followup'
  | 'profile';

interface UserPortalProps {
  user: AuthUser;
  onLogout: () => void;
  onUserRefresh: () => void;
}

export function UserPortal({ user, onLogout, onUserRefresh }: UserPortalProps) {
  const [tab, setTab] = useState<PortalTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState('');

  const [caseRecord, setCaseRecord] = useState<{
    case_code: string;
    goal: string;
    selectedServices: string[];
    intake_step: number;
    intakeData: Record<string, string>;
    status: string;
    is_draft: number;
  } | null>(null);
  const [dimensions, setDimensions] = useState<AssessmentDimension[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);

  // Intake form state
  const [intakeStep, setIntakeStep] = useState(1);
  const [goal, setGoal] = useState('آمادگی جامع پیش از ازدواج');
  const [selectedServices, setSelectedServices] = useState<string[]>(['ارزیابی هفت‌گانه', 'دوره ۱۲ جلسه‌ای']);
  const [intakeCity, setIntakeCity] = useState('');
  const [intakeEducation, setIntakeEducation] = useState('');
  const [intakeFamilyStatus, setIntakeFamilyStatus] = useState('');
  const [intakeAgreement, setIntakeAgreement] = useState(false);

  // Assessment interaction state
  const [activeDimId, setActiveDimId] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  // Course interaction state
  const [activeCourseId, setActiveCourseId] = useState<number>(0);
  const [activeLessonId, setActiveLessonId] = useState<number>(0);
  const [quizChoice, setQuizChoice] = useState<number>(0);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  }

  async function loadCore() {
    const [caseRes, dimRes, courseRes] = await Promise.all([
      apiRequest<{ caseRecord: typeof caseRecord }>('/cases/my'),
      apiRequest<{ dimensions: AssessmentDimension[] }>('/assessments/dimensions'),
      apiRequest<{ courses: CourseItem[] }>('/courses'),
    ]);
    if (caseRes.caseRecord) {
      setCaseRecord(caseRes.caseRecord);
      setGoal(caseRes.caseRecord.goal || 'آمادگی جامع پیش از ازدواج');
      if (caseRes.caseRecord.selectedServices?.length) setSelectedServices(caseRes.caseRecord.selectedServices);
      setIntakeStep(caseRes.caseRecord.intake_step || 1);
      setIntakeCity(caseRes.caseRecord.intakeData?.city || '');
      setIntakeEducation(caseRes.caseRecord.intakeData?.education || '');
      setIntakeFamilyStatus(caseRes.caseRecord.intakeData?.familyStatus || '');
      setIntakeAgreement(caseRes.caseRecord.is_draft === 0);
    }
    setDimensions(dimRes.dimensions);
    if (dimRes.dimensions.length > 0 && !activeDimId) {
      setActiveDimId(dimRes.dimensions[0].id);
    }
    setCourses(courseRes.courses);
    if (courseRes.courses.length > 0 && !activeCourseId) {
      setActiveCourseId(courseRes.courses[0].id);
      if (courseRes.courses[0].lessons.length > 0) {
        setActiveLessonId(courseRes.courses[0].lessons[0].id);
      }
    }
  }

  useEffect(() => {
    loadCore().catch(() => {});
  }, []);

  async function saveIntake(isDraft: boolean) {
    if (!isDraft && !intakeAgreement) {
      notify('برای ثبت نهایی پرونده، تایید قوانین و قرارداد پذیرش الزامی است.');
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>('/cases/intake', {
        method: 'PUT',
        body: {
          goal,
          selectedServices,
          intakeStep,
          intakeData: { city: intakeCity, education: intakeEducation, familyStatus: intakeFamilyStatus },
          isDraft,
        },
      });
      notify(res.message);
      await loadCore();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'خطا در ذخیره پرونده');
    }
  }

  async function submitAssessment(e: FormEvent) {
    e.preventDefault();
    const activeDim = dimensions.find((d) => d.id === activeDimId);
    if (!activeDim) return;
    const payloadAnswers: Record<string, number> = {};
    activeDim.questions.forEach((q) => {
      payloadAnswers[String(q.id)] = answers[String(q.id)] ?? 75;
    });
    try {
      const res = await apiRequest<{ scorePercent: number; riskLevel: string; disclaimer: string }>('/assessments/submit', {
        method: 'POST',
        body: { dimensionId: activeDim.id, answers: payloadAnswers },
      });
      notify(`ارزیابی «${activeDim.title_fa}» با امتیاز ${toPersianDigits(res.scorePercent)}٪ ثبت شد.`);
      await loadCore();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'خطا در ثبت ارزیابی');
    }
  }

  async function enrollCourse(courseId: number) {
    try {
      const res = await apiRequest<{ message: string }>(`/courses/${courseId}/enroll`, { method: 'POST' });
      notify(res.message);
      await loadCore();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'خطا در ثبت‌نام دوره');
    }
  }

  async function completeLesson(courseId: number, lessonId: number) {
    try {
      const res = await apiRequest<{ message: string; progressPercent: number }>(
        `/courses/${courseId}/lessons/${lessonId}/complete`,
        {
          method: 'POST',
          body: { selectedAnswerIndex: quizChoice },
        }
      );
      notify(res.message);
      await loadCore();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'خطا در ثبت درس');
    }
  }

  const completedDimsCount = dimensions.filter((d) => d.submission !== null).length;
  const assessmentProgress = dimensions.length ? Math.round((completedDimsCount / dimensions.length) * 100) : 0;
  const coreCourse = courses.find((c) => c.is_core_12 === 1) || courses[0];
  const coreCourseProgress = coreCourse?.enrollment?.progress_percent || 0;

  const navItems: Array<{ id: PortalTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'داشبورد مسیر ازدواج', icon: LayoutDashboard },
    { id: 'intake', label: 'تشکیل پرونده', icon: ClipboardList },
    { id: 'assessments', label: 'ارزیابی هفت‌گانه', icon: FileCheck2 },
    { id: 'courses', label: 'آموزش و دوره‌ها', icon: BookOpen },
    { id: 'couple', label: 'شناخت زوج', icon: Users },
    { id: 'lifeplan', label: 'نقشه زندگی مشترک', icon: Compass },
    { id: 'family', label: 'مدیریت خانواده‌ها', icon: Home },
    { id: 'specialists', label: 'متخصصان و نوبت‌دهی', icon: Calendar },
    { id: 'support', label: 'حمایت اقتصادی و مالی', icon: Wallet },
    { id: 'followup', label: 'پیگیری ۵ ساله و بحران', icon: ShieldAlert },
    { id: 'profile', label: 'پروفایل، اعلان و شکایت', icon: User },
  ];

  const activeDim = dimensions.find((d) => d.id === activeDimId);
  const activeCourse = courses.find((c) => c.id === activeCourseId);
  const activeLesson = activeCourse?.lessons.find((l) => l.id === activeLessonId) || activeCourse?.lessons[0];

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar Desktop */}
      <aside className="no-print hidden lg:flex lg:flex-col w-64 bg-white border-l border-slate-200 shrink-0">
        <div className="p-5 border-b border-slate-200 flex items-center gap-2.5">
          <HeartHandshake className="w-5 h-5 text-teal-700 shrink-0" />
          <span className="text-base font-extrabold text-slate-900">همراه ازدواج پایدار</span>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active ? 'bg-teal-50 text-teal-800 font-bold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="p-4 border-t border-slate-200 space-y-2">
          <p className="text-xs font-bold text-slate-900 truncate">{user.fullName}</p>
          <p className="text-xs text-slate-500 truncate">{user.roleLabel}</p>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>خروج امن</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-white h-full border-l border-slate-200 flex flex-col p-4">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <span className="font-bold text-slate-900">منوی سامانه</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="بستن منو">
                <X className="w-5 h-5 text-slate-600" />
              </button>
            </div>
            <nav className="flex-1 py-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      tab === item.id ? 'bg-teal-50 text-teal-800 font-bold' : 'text-slate-600'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={onLogout}
              className="w-full py-2 text-xs font-semibold text-rose-700 bg-rose-50 rounded-lg"
            >
              خروج امن
            </button>
          </div>
          <div className="flex-1 bg-slate-900/30" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
              aria-label="باز کردن منو"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-bold text-slate-900 truncate">
              {navItems.find((i) => i.id === tab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-600 shrink-0">
            {caseRecord && (
              <span className="hidden sm:inline font-mono-tabular">
                کد پرونده: <strong className="text-slate-900">{caseRecord.case_code}</strong>
              </span>
            )}
            <button
              type="button"
              onClick={() => setTab('followup')}
              className="px-3 py-1.5 bg-rose-50 text-rose-800 border border-rose-200 font-semibold rounded-lg hover:bg-rose-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              گزارش فوری بحران
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto space-y-6">
          {toast && (
            <div className="no-print p-3.5 bg-teal-50 border border-teal-200 text-teal-900 text-sm rounded-xl flex items-center justify-between">
              <span>{toast}</span>
              <button type="button" onClick={() => setToast('')} className="text-xs font-bold cursor-pointer">
                بستن
              </button>
            </div>
          )}

          {tab === 'dashboard' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h1 className="text-xl font-bold text-slate-900">سلام {user.fullName}</h1>
                    <p className="text-sm text-slate-600 mt-1">
                      وضعیت فعلی پرونده: <strong>{caseRecord?.status || 'در انتظار تکمیل'}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab(caseRecord?.is_draft ? 'intake' : 'assessments')}
                    className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {caseRecord?.is_draft ? 'تکمیل فرم پذیرش' : 'ادامه ارزیابی و آموزش'}
                  </button>
                </div>

                {/* Graphical Timeline */}
                <div className="pt-4 border-t border-slate-200">
                  <p className="text-xs font-semibold text-slate-500 mb-4">نمای گرافیکی مراحل مسیر ازدواج پایدار</p>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                    {[
                      { title: '۱. تشکیل پرونده', done: caseRecord?.is_draft === 0, action: () => setTab('intake') },
                      { title: '۲. ارزیابی هفت‌گانه', done: assessmentProgress === 100, action: () => setTab('assessments') },
                      { title: '۳. دوره ۱۲ جلسه‌ای', done: coreCourseProgress === 100, action: () => setTab('courses') },
                      { title: '۴. شناخت زوج و نقشه', done: false, action: () => setTab('couple') },
                      { title: '۵. پیگیری پنج‌ساله', done: false, action: () => setTab('followup') },
                    ].map((st) => (
                      <button
                        key={st.title}
                        type="button"
                        onClick={st.action}
                        className={`p-3.5 rounded-lg border text-right transition-colors cursor-pointer ${
                          st.done
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold">{st.title}</span>
                          {st.done && <CheckCircle2 className="w-4 h-4 text-emerald-700" />}
                        </div>
                        <p className="text-[11px] mt-1 text-slate-500">{st.done ? 'تکمیل‌شده' : 'در جریان / آماده اجرا'}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* KPI Progress Strip */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                  <p className="text-xs text-slate-500">پیشرفت ارزیابی هفت‌گانه</p>
                  <p className="text-2xl font-extrabold text-slate-900 tabular-nums-fa">
                    {toPersianDigits(assessmentProgress)}٪
                  </p>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-teal-700 transition-all" style={{ width: `${assessmentProgress}%` }} />
                  </div>
                  <p className="text-xs text-slate-500 tabular-nums-fa">
                    {toPersianDigits(completedDimsCount)} از {toPersianDigits(dimensions.length)} حوزه تکمیل شده
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                  <p className="text-xs text-slate-500">پیشرفت دوره محوری ۱۲ جلسه‌ای</p>
                  <p className="text-2xl font-extrabold text-slate-900 tabular-nums-fa">
                    {toPersianDigits(coreCourseProgress)}٪
                  </p>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-teal-700 transition-all" style={{ width: `${coreCourseProgress}%` }} />
                  </div>
                  <p className="text-xs text-slate-500">
                    {coreCourse?.enrollment?.certificate_code
                      ? `گواهی صادر شده: ${coreCourse.enrollment.certificate_code}`
                      : 'شامل آزمون پایان هر جلسه'}
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <p className="text-xs text-slate-500">دسترسی سریع خدمات</p>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => setTab('specialists')}
                      className="text-right text-sm font-semibold text-teal-800 hover:underline cursor-pointer"
                    >
                      رزرو جلسه با متخصص ←
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('lifeplan')}
                      className="text-right text-sm font-semibold text-teal-800 hover:underline cursor-pointer"
                    >
                      تنظیم نقشه زندگی مشترک ←
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('support')}
                      className="text-right text-sm font-semibold text-teal-800 hover:underline cursor-pointer"
                    >
                      درخواست حمایت اقتصادی ←
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'intake' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">فرم چندمرحله‌ای تشکیل پرونده (Intake)</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    می‌توانید اطلاعات را در هر مرحله به صورت موقت ذخیره کرده و بعداً ادامه دهید.
                  </p>
                </div>
                <span className="text-xs font-bold text-teal-800 tabular-nums-fa">مرحله {toPersianDigits(intakeStep)} از ۳</span>
              </div>

              <div className="flex gap-2">
                {[1, 2, 3].map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setIntakeStep(step)}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                      intakeStep === step
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {step === 1 ? '۱. اطلاعات پایه و هدف' : step === 2 ? '۲. انتخاب خدمات مورد نیاز' : '۳. تایید قوانین و ثبت نهایی'}
                  </button>
                ))}
              </div>

              {intakeStep === 1 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-slate-700">هدف اصلی مراجعه</label>
                    <select
                      value={goal}
                      onChange={(e) => setGoal(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="آمادگی جامع پیش از ازدواج">آمادگی جامع پیش از ازدواج</option>
                      <option value="ارزیابی و شناخت زوج پیش از عقد">ارزیابی و شناخت زوج پیش از عقد</option>
                      <option value="دریافت مشاوره و آموزش پس از ازدواج">دریافت مشاوره و آموزش پس از ازدواج</option>
                      <option value="نیاز به حمایت اقتصادی و مشاوره خانواده">نیاز به حمایت اقتصادی و مشاوره خانواده</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-slate-700">شهر محل سکونت</label>
                    <input
                      type="text"
                      value={intakeCity}
                      onChange={(e) => setIntakeCity(e.target.value)}
                      placeholder="تهران، اصفهان، مشهد..."
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-slate-700">تحصیلات و وضعیت شغلی</label>
                    <input
                      type="text"
                      value={intakeEducation}
                      onChange={(e) => setIntakeEducation(e.target.value)}
                      placeholder="کارشناسی ارشد / شاغل"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-slate-700">وضعیت فعلی آشنایی یا تاهل</label>
                    <input
                      type="text"
                      value={intakeFamilyStatus}
                      onChange={(e) => setIntakeFamilyStatus(e.target.value)}
                      placeholder="در آستانه آشنایی / نامزد / سال اول ازدواج"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {intakeStep === 2 && (
                <div className="space-y-3">
                  <p className="text-sm font-medium text-slate-700">خدمات مورد نیاز خود را انتخاب کنید:</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      'ارزیابی هفت‌گانه',
                      'دوره ۱۲ جلسه‌ای',
                      'مشاوره تخصصی روانشناسی',
                      'مشاوره حقوقی شروط ضمن عقد',
                      'آموزش خانواده‌های طرفین',
                      'بررسی حمایت اقتصادی',
                    ].map((srv) => {
                      const checked = selectedServices.includes(srv);
                      return (
                        <label
                          key={srv}
                          className={`p-3.5 rounded-lg border flex items-center gap-3 cursor-pointer text-sm ${
                            checked ? 'bg-teal-50 border-teal-200 text-teal-900 font-semibold' : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedServices((prev) =>
                                prev.includes(srv) ? prev.filter((x) => x !== srv) : [...prev, srv]
                              )
                            }
                            className="rounded border-slate-300 text-teal-700"
                          />
                          <span>{srv}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {intakeStep === 3 && (
                <div className="space-y-4">
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-700 space-y-2">
                    <p><strong>خلاصه هدف:</strong> {goal}</p>
                    <p><strong>خدمات انتخابی:</strong> {selectedServices.join('، ')}</p>
                  </div>
                  <label className="flex items-start gap-3 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={intakeAgreement}
                      onChange={(e) => setIntakeAgreement(e.target.checked)}
                      className="mt-1 rounded border-slate-300 text-teal-700"
                    />
                    <span>
                      صحت اطلاعات واردشده و شرایط محرمانگی پرونده را تایید می‌کنم و مایل به فعال‌سازی نهایی پرونده هستم.
                    </span>
                  </label>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => saveIntake(true)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold rounded-lg cursor-pointer"
                >
                  ذخیره موقت پیش‌نویس
                </button>
                <div className="flex items-center gap-2">
                  {intakeStep < 3 ? (
                    <button
                      type="button"
                      onClick={() => setIntakeStep((s) => s + 1)}
                      className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
                    >
                      مرحله بعد
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => saveIntake(false)}
                      className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
                    >
                      ثبت نهایی و فعال‌سازی پرونده
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'assessments' && (
            <div className="space-y-6">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900 leading-relaxed">
                <strong>تذکر حرفه‌ای:</strong> طبقه‌بندی چهارسطحی (سبز، زرد، نارنجی، قرمز) صرفاً یک شاخص کمکی مدیریتی و
                آموزشی برای پیشنهاد خدمات است و به هیچ عنوان حکم قطعی روانشناختی یا پزشکی محسوب نمی‌شود.
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-4 space-y-2">
                  {dimensions.map((d) => {
                    const active = d.id === activeDimId;
                    const meta = d.submission ? getRiskMeta(d.submission.risk_level) : null;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setActiveDimId(d.id)}
                        className={`w-full text-right p-4 rounded-xl border transition-colors cursor-pointer ${
                          active ? 'bg-white border-teal-700 ring-1 ring-teal-700' : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900">{d.title_fa}</span>
                          {d.submission && (
                            <span className="text-xs font-bold text-teal-800 tabular-nums-fa">
                              {toPersianDigits(d.submission.score_percent)}٪
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">{meta ? meta.label : 'در انتظار تکمیل'}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="lg:col-span-8">
                  {activeDim && (
                    <form onSubmit={submitAssessment} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900">{activeDim.title_fa}</h2>
                        <p className="text-sm text-slate-600 mt-1">{activeDim.description_fa}</p>
                      </div>

                      {activeDim.submission && (
                        <div
                          className={`p-4 rounded-lg border text-sm ${getRiskMeta(activeDim.submission.risk_level).surfaceClass} ${
                            getRiskMeta(activeDim.submission.risk_level).textClass
                          }`}
                        >
                          <p className="font-bold">
                            نتیجه ثبت‌شده: {toPersianDigits(activeDim.submission.score_percent)}٪ ·{' '}
                            {getRiskMeta(activeDim.submission.risk_level).label}
                          </p>
                          <p className="text-xs mt-1">{getRiskMeta(activeDim.submission.risk_level).guidance}</p>
                        </div>
                      )}

                      <div className="space-y-5 divide-y divide-slate-100">
                        {activeDim.questions.map((q, idx) => (
                          <div key={q.id} className="pt-4 first:pt-0 space-y-2.5">
                            <p className="text-sm font-semibold text-slate-900">
                              {toPersianDigits(idx + 1)}. {q.question_text}
                            </p>
                            <div className="space-y-2">
                              {q.options.map((opt) => (
                                <label
                                  key={opt.label}
                                  className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer"
                                >
                                  <input
                                    type="radio"
                                    name={`q-${q.id}`}
                                    checked={(answers[String(q.id)] ?? 75) === opt.score}
                                    onChange={() => setAnswers((prev) => ({ ...prev, [String(q.id)]: opt.score }))}
                                    className="text-teal-700 focus:ring-teal-700"
                                  />
                                  <span>{opt.label}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>

                      <button
                        type="submit"
                        className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
                      >
                        ثبت پاسخ‌های این حوزه و محاسبه نتیجه
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'courses' && (
            <div className="space-y-6">
              <div className="flex flex-wrap gap-2">
                {courses.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setActiveCourseId(c.id);
                      if (c.lessons[0]) setActiveLessonId(c.lessons[0].id);
                    }}
                    className={`px-4 py-2 text-sm font-semibold rounded-lg border cursor-pointer ${
                      activeCourseId === c.id
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {c.title}
                  </button>
                ))}
              </div>

              {activeCourse && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">{activeCourse.title}</h2>
                      <p className="text-xs text-slate-500 mt-1">مدرس: {activeCourse.instructor_name}</p>
                    </div>
                    {!activeCourse.enrollment ? (
                      <button
                        type="button"
                        onClick={() => enrollCourse(activeCourse.id)}
                        className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
                      >
                        ثبت‌نام رایگان در دوره
                      </button>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex justify-between text-xs font-semibold text-slate-700">
                          <span>پیشرفت دوره</span>
                          <span className="tabular-nums-fa">{toPersianDigits(activeCourse.enrollment.progress_percent)}٪</span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-teal-700"
                            style={{ width: `${activeCourse.enrollment.progress_percent}%` }}
                          />
                        </div>
                        {activeCourse.enrollment.certificate_code && (
                          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
                            <Award className="w-4 h-4 shrink-0" />
                            <span>
                              گواهی پایان دوره: <strong className="font-mono-tabular">{activeCourse.enrollment.certificate_code}</strong>
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="divide-y divide-slate-100 border-t border-slate-200 pt-2 max-h-96 overflow-y-auto">
                      {activeCourse.lessons.map((l) => {
                        const completed = activeCourse.enrollment?.completedLessons.includes(l.id);
                        return (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => {
                              setActiveLessonId(l.id);
                              setQuizChoice(0);
                            }}
                            className={`w-full text-right py-2.5 px-2 text-xs flex items-center justify-between gap-2 rounded cursor-pointer ${
                              activeLesson?.id === l.id ? 'bg-teal-50 text-teal-900 font-bold' : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="truncate">{l.title}</span>
                            {completed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="lg:col-span-8">
                    {activeLesson && (
                      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-bold text-slate-900">{activeLesson.title}</h3>
                          <span className="text-xs text-slate-500 tabular-nums-fa">
                            مدت مطالعه: {toPersianDigits(activeLesson.duration_minutes)} دقیقه
                          </span>
                        </div>
                        <p className="text-sm text-slate-700 leading-loose bg-slate-50 border border-slate-200 rounded-lg p-5">
                          {activeLesson.content_body}
                        </p>

                        {activeLesson.quiz.length > 0 && (
                          <div className="space-y-3 pt-2 border-t border-slate-200">
                            <h4 className="text-sm font-bold text-slate-900">آزمون کوتاه پایان جلسه</h4>
                            <p className="text-sm text-slate-800">{activeLesson.quiz[0].question}</p>
                            <div className="space-y-2">
                              {activeLesson.quiz[0].options.map((opt, idx) => (
                                <label key={opt} className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                                  <input
                                    type="radio"
                                    name="lesson-quiz"
                                    checked={quizChoice === idx}
                                    onChange={() => setQuizChoice(idx)}
                                    className="text-teal-700"
                                  />
                                  <span>{opt}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                        )}

                        {activeCourse.enrollment ? (
                          <button
                            type="button"
                            onClick={() => completeLesson(activeCourse.id, activeLesson.id)}
                            className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
                          >
                            ثبت اتمام جلسه و ارزیابی آزمون
                          </button>
                        ) : (
                          <p className="text-xs text-amber-800">برای ثبت پیشرفت و شرکت در آزمون، ابتدا در دوره ثبت‌نام کنید.</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'couple' && <CoupleRecognitionView onNotify={notify} />}
          {tab === 'lifeplan' && <LifePlanView onNotify={notify} />}
          {tab === 'family' && <FamilyManagementView onNotify={notify} />}
          {tab === 'specialists' && <SpecialistsAndBookingView onNotify={notify} />}
          {tab === 'support' && <SupportAndPaymentsView onNotify={notify} />}
          {tab === 'followup' && <FollowUpAndCrisisView onNotify={notify} />}
          {tab === 'profile' && (
            <ProfileNotificationsComplaintsView user={user} onNotify={notify} onUserUpdated={onUserRefresh} />
          )}
        </main>
      </div>
    </div>
  );
}
