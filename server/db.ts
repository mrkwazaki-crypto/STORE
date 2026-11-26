import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export function initDatabase(): Database.Database {
  const dataDir = path.resolve(process.cwd(), 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'hamrah.db');
  const db = new Database(dbPath);

  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      label_fa TEXT NOT NULL,
      description TEXT NOT NULL,
      permissions_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      mobile TEXT UNIQUE NOT NULL,
      password_hash TEXT,
      role_id INTEGER NOT NULL REFERENCES roles(id),
      specialist_domain TEXT,
      mfa_enabled INTEGER NOT NULL DEFAULT 0,
      mfa_secret TEXT,
      recovery_codes_json TEXT,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER,
      is_active INTEGER NOT NULL DEFAULT 1,
      email_verified INTEGER NOT NULL DEFAULT 0,
      mobile_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      age INTEGER,
      education TEXT,
      city TEXT,
      occupation TEXT,
      avatar_url TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS consents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      consent_type TEXT NOT NULL,
      accepted_at TEXT NOT NULL DEFAULT (datetime('now')),
      ip_address TEXT,
      version TEXT NOT NULL DEFAULT '1.0'
    );

    CREATE TABLE IF NOT EXISTS individual_cases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      case_code TEXT UNIQUE NOT NULL,
      goal TEXT NOT NULL DEFAULT '',
      selected_services_json TEXT NOT NULL DEFAULT '[]',
      intake_step INTEGER NOT NULL DEFAULT 1,
      intake_data_enc TEXT,
      status TEXT NOT NULL DEFAULT 'در انتظار تکمیل',
      assigned_officer_id INTEGER REFERENCES users(id),
      is_draft INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS couple_cases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_code TEXT UNIQUE NOT NULL,
      partner_a_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      partner_b_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      invite_code TEXT UNIQUE NOT NULL,
      proposed_marriage_date TEXT,
      status TEXT NOT NULL DEFAULT 'در انتظار پیوستن طرف مقابل',
      agreement_summary TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS couple_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      couple_case_id INTEGER NOT NULL REFERENCES couple_cases(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      topics TEXT NOT NULL,
      agreements TEXT NOT NULL,
      action_items TEXT NOT NULL,
      created_by INTEGER NOT NULL REFERENCES users(id),
      session_date TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS family_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      relation_side TEXT NOT NULL,
      parent_names TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      emotional_support_score INTEGER NOT NULL DEFAULT 0,
      financial_support_score INTEGER NOT NULL DEFAULT 0,
      completed_modules_json TEXT NOT NULL DEFAULT '[]',
      consent_given INTEGER NOT NULL DEFAULT 1,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS assessment_dimensions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      title_fa TEXT NOT NULL,
      description_fa TEXT NOT NULL,
      sort_order INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assessment_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dimension_id INTEGER NOT NULL REFERENCES assessment_dimensions(id) ON DELETE CASCADE,
      question_text TEXT NOT NULL,
      question_type TEXT NOT NULL DEFAULT 'choice',
      options_json TEXT NOT NULL DEFAULT '[]',
      weight INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS assessment_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      dimension_id INTEGER NOT NULL REFERENCES assessment_dimensions(id) ON DELETE CASCADE,
      answers_enc TEXT NOT NULL,
      score_percent INTEGER NOT NULL,
      risk_level TEXT NOT NULL,
      submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, dimension_id)
    );

    CREATE TABLE IF NOT EXISTS courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      instructor_name TEXT NOT NULL,
      duration_hours INTEGER NOT NULL DEFAULT 12,
      is_core_12 INTEGER NOT NULL DEFAULT 0,
      price_toman INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS lessons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      lesson_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      content_type TEXT NOT NULL DEFAULT 'text',
      content_body TEXT NOT NULL,
      quiz_json TEXT NOT NULL DEFAULT '[]',
      duration_minutes INTEGER NOT NULL DEFAULT 30
    );

    CREATE TABLE IF NOT EXISTS enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      completed_lessons_json TEXT NOT NULL DEFAULT '[]',
      quiz_scores_json TEXT NOT NULL DEFAULT '{}',
      progress_percent INTEGER NOT NULL DEFAULT 0,
      certificate_code TEXT,
      enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT,
      UNIQUE(user_id, course_id)
    );

    CREATE TABLE IF NOT EXISTS specialists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      full_name TEXT NOT NULL,
      specialty TEXT NOT NULL,
      domain_code TEXT NOT NULL,
      license_number TEXT NOT NULL,
      bio TEXT NOT NULL,
      avatar_url TEXT NOT NULL,
      fee_toman INTEGER NOT NULL DEFAULT 450000,
      available_slots_json TEXT NOT NULL DEFAULT '[]',
      is_verified INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      specialist_id INTEGER NOT NULL REFERENCES specialists(id) ON DELETE CASCADE,
      couple_case_id INTEGER REFERENCES couple_cases(id) ON DELETE SET NULL,
      slot_label TEXT NOT NULL,
      scheduled_date_jalali TEXT NOT NULL,
      topic TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'رزرو شده',
      session_report_enc TEXT,
      fee_toman INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS referrals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_id INTEGER NOT NULL REFERENCES individual_cases(id) ON DELETE CASCADE,
      from_user_id INTEGER NOT NULL REFERENCES users(id),
      to_specialist_id INTEGER NOT NULL REFERENCES specialists(id),
      reason TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'عادی',
      status TEXT NOT NULL DEFAULT 'ارجاع شده',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS life_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      couple_case_id INTEGER NOT NULL REFERENCES couple_cases(id) ON DELETE CASCADE,
      topic_key TEXT NOT NULL,
      topic_label TEXT NOT NULL,
      partner_a_view TEXT NOT NULL DEFAULT '',
      partner_b_view TEXT NOT NULL DEFAULT '',
      agreement_percent INTEGER NOT NULL DEFAULT 50,
      disagreement_note TEXT NOT NULL DEFAULT '',
      final_decision TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(couple_case_id, topic_key)
    );

    CREATE TABLE IF NOT EXISTS sponsors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      sponsor_type TEXT NOT NULL,
      support_categories_json TEXT NOT NULL,
      total_budget_toman INTEGER NOT NULL,
      allocated_toman INTEGER NOT NULL DEFAULT 0,
      conditions_text TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS support_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      couple_case_id INTEGER REFERENCES couple_cases(id) ON DELETE SET NULL,
      support_type TEXT NOT NULL,
      requested_amount_toman INTEGER NOT NULL,
      reason_enc TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'متوسط',
      status TEXT NOT NULL DEFAULT 'در حال بررسی',
      allocated_sponsor_id INTEGER REFERENCES sponsors(id),
      approved_amount_toman INTEGER NOT NULL DEFAULT 0,
      reviewed_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      invoice_number TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      amount_toman INTEGER NOT NULL,
      payment_type TEXT NOT NULL DEFAULT 'خدمات مشاوره',
      status TEXT NOT NULL DEFAULT 'در انتظار پرداخت',
      gateway_ref TEXT,
      paid_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS follow_ups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      couple_case_id INTEGER REFERENCES couple_cases(id) ON DELETE SET NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      milestone_label TEXT NOT NULL,
      satisfaction_score INTEGER NOT NULL,
      challenges_enc TEXT NOT NULL,
      needs_help INTEGER NOT NULL DEFAULT 0,
      submitted_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS crisis_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      couple_case_id INTEGER REFERENCES couple_cases(id) ON DELETE SET NULL,
      severity TEXT NOT NULL,
      category TEXT NOT NULL,
      description_enc TEXT NOT NULL,
      auto_referral_target TEXT NOT NULL,
      safety_protocol_active INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'باز',
      handled_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'عمومی',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      subject TEXT NOT NULL,
      details TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ثبت شده',
      admin_response TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER,
      actor_username TEXT NOT NULL,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT,
      details TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_appointments_user ON appointments(user_id);
    CREATE INDEX IF NOT EXISTS idx_crisis_severity ON crisis_alerts(severity, status);
  `);

  seedInitialData(db);
  return db;
}

function seedInitialData(db: Database.Database): void {
  const roleCount = (db.prepare('SELECT COUNT(*) as c FROM roles').get() as { c: number }).c;
  if (roleCount === 0) {
    const insertRole = db.prepare(
      'INSERT INTO roles (name, label_fa, description, permissions_json) VALUES (?, ?, ?, ?)'
    );
    insertRole.run(
      'super_admin',
      'مدیر اصلی سیستم',
      'دسترسی کامل به تمامی ماژول‌ها، تفویض مجوز، ممیزی امنیت و پشتیبان‌گیری',
      JSON.stringify(['*'])
    );
    insertRole.run(
      'org_manager',
      'مدیر مجموعه',
      'مدیریت کاربران، دوره‌ها، گزارش‌های عملیاتی و پایش خدمات بدون تغییر تنظیمات امنیتی کلان',
      JSON.stringify(['users:read', 'courses:manage', 'reports:read', 'support:review'])
    );
    insertRole.run(
      'intake_officer',
      'مسئول پذیرش / مدیر پرونده',
      'بررسی تشکیل پرونده‌ها، ارجاع به متخصصان و پیگیری وضعیت متقاضیان',
      JSON.stringify(['cases:manage', 'referrals:create', 'appointments:read'])
    );
    insertRole.run(
      'specialist',
      'مشاور و متخصص',
      'دسترسی محدود به پرونده‌های ارجاع‌شده هم‌حوزه، ثبت گزارش جلسه و مدیریت نوبت‌ها',
      JSON.stringify(['assigned_cases:read', 'session_reports:write', 'appointments:manage'])
    );
    insertRole.run(
      'applicant',
      'کاربر متقاضی / زوج',
      'دسترسی به پرونده شخصی، ارزیابی هفت‌گانه، دوره‌ها، شناخت زوج، نقشه زندگی و خدمات',
      JSON.stringify(['self:manage', 'courses:enroll', 'appointments:book', 'crisis:report'])
    );
    insertRole.run(
      'guest',
      'کاربر عادی',
      'مشاهده راهنمای عمومی و معرفی ساختار طرح',
      JSON.stringify(['public:read'])
    );
  }

  // Ensure super_admin account (ostad firozi) exists without a hardcoded literal password
  const superAdminRole = db
    .prepare("SELECT id FROM roles WHERE name = 'super_admin'")
    .get() as { id: number };
  const adminExists = db
    .prepare("SELECT id FROM users WHERE LOWER(username) = 'ostad firozi'")
    .get();
  if (!adminExists) {
    db.prepare(
      `INSERT INTO users (username, full_name, email, mobile, password_hash, role_id, mfa_enabled, must_change_password, email_verified, mobile_verified)
       VALUES (?, ?, ?, ?, NULL, ?, 1, 0, 1, 1)`
    ).run(
      'ostad firozi',
      'استاد فیروزی (مدیر اصلی سامانه)',
      'admin@hamrah-ezdevaj.ir',
      '09120000001',
      superAdminRole.id
    );
  }

  // Seed 7 Assessment Dimensions + Questions
  const dimCount = (db.prepare('SELECT COUNT(*) as c FROM assessment_dimensions').get() as { c: number }).c;
  if (dimCount === 0) {
    const dims = [
      {
        code: 'psychological',
        title: 'آمادگی روانی و هیجانی',
        desc: 'ارزیابی ثبات هیجانی، مدیریت خشم، تاب‌آوری و بلوغ عاطفی پیش از ازدواج',
        questions: [
          'در هنگام بروز اختلاف شدید با دیگران، تا چه میزان می‌توانید بدون واکنش تند گفتگو را ادامه دهید؟',
          'چقدر با الگوهای واکنش خود در زمان استرس، اضطراب یا خستگی آشنا هستید و برای مدیریت آن راهکار دارید؟',
          'در صورت شنیدن نقد یا مخالفت منطقی از طرف مقابل، معمولاً چگونه واکنش نشان می‌دهید؟',
        ],
      },
      {
        code: 'communication',
        title: 'مهارت‌های ارتباطی و حل تعارض',
        desc: 'بررسی گوش دادن فعال، شفافیت در بیان نیازها و روش‌های سازنده حل اختلاف',
        questions: [
          'تا چه اندازه قادر هستید خواسته‌ها و ناراحتی‌های خود را با جملات محترمانه و بدون سرزنش بیان کنید؟',
          'وقتی بحث به بن‌بست می‌رسد، چقدر برای زمان تنفس و بازگشت مجدد به گفتگو توافق‌پذیر هستید؟',
          'چقدر به نشانه‌های غیرکلامی و احساسات بیان‌نشده طرف مقابل توجه می‌کنید؟',
        ],
      },
      {
        code: 'values',
        title: 'ارزش‌ها، باورها و سبک زندگی',
        desc: 'هم‌سویی در باورهای بنیادین، اخلاقیات، حریم خصوصی و اولویت‌های فرهنگی',
        questions: [
          'درباره اصول اخلاقی، صداقت و مرزهای ارتباطی با دوستان و همکاران تا چه حد شفاف گفتگو کرده‌اید؟',
          'میزان اهمیت پایبندی به آداب فرهنگی، مذهبی و سبک پوشش و معاشرت در زندگی آینده چقدر برای شما هم‌راستاست؟',
          'در مورد مدیریت زمان بین کار، استراحت، سفر و معاشرت چقدر دیدگاه روشنی دارید؟',
        ],
      },
      {
        code: 'financial',
        title: 'سواد مالی و مدیریت اقتصادی',
        desc: 'بررسی شفافیت درآمد و بدهی، الگوی پس‌انداز، استقلال مالی و تقسیم هزینه‌ها',
        questions: [
          'تا چه میزان درباره وضعیت واقعی درآمد، پس‌انداز، اقساط و تعهدات مالی شفافیت کامل دارید؟',
          'درباره نحوه مدیریت حساب‌های مشترک یا مستقل و اولویت‌بندی مخارج زندگی به توافق رسیده‌اید؟',
          'در مواجهه با بحران‌های اقتصادی غیرمنتظره، چقدر برنامه جایگزین و آمادگی انعطاف در هزینه‌ها دارید؟',
        ],
      },
      {
        code: 'family',
        title: 'مرزهای خانوادگی و نقش والدین',
        desc: 'سنجش استقلال تصمیم‌گیری زوج در عین احترام و ارتباط سالم با خانواده‌های مبدأ',
        questions: [
          'در تصمیم‌گیری‌های کلیدی زندگی مشترک، تا چه حد بین مشورت گرفتن از والدین و حفظ استقلال زوج تفکیک قائل هستید؟',
          'چگونه از حریم مسائل خصوصی زندگی مشترک در برابر مداخله یا قضاوت اطرافیان محافظت می‌کنید؟',
          'میزان آمادگی شما برای ایجاد تعادل عاطفی و زمانی در رفت‌وآمد با هر دو خانواده چقدر است؟',
        ],
      },
      {
        code: 'health',
        title: 'سلامت جسمی و بهداشت زندگی',
        desc: 'آگاهی از وضعیت سلامت عمومی، آزمایش‌های پیش از ازدواج، خواب، تغذیه و عادات زیستی',
        questions: [
          'تا چه حد درباره سوابق پزشکی، بیماری‌های مزمن یا مصرف داروهای خاص با صداقت کامل اطلاع‌رسانی کرده‌اید؟',
          'سبک زندگی روزمره شما از نظر خواب منظم، تحرک بدنی و سلامت جسمی در چه وضعیتی است؟',
          'درباره سلامت باروری، زمان‌بندی فرزندآوری و مراقبت‌های بهداشتی مشترک تا چه حد هم‌فکری کرده‌اید؟',
        ],
      },
      {
        code: 'legal',
        title: 'آگاهی حقوقی و مسئولیت‌پذیری مدنی',
        desc: 'شناخت حقوق و تکالیف قانونی ازدواج، شروط ضمن عقد و تعهدات متقابل',
        questions: [
          'چقدر با حقوق و تکالیف قانونی زوجین، ثبت رسمی شروط ضمن عقد و آثار آن آشنایی دارید؟',
          'در زمینه اشتغال، ادامه تحصیل، محل سکونت و تصمیم‌گیری‌های حقوقی خانواده چه میزان گفتگوی شفاف انجام شده است؟',
          'در صورت نیاز به قرارداد یا توافق مکتوب برای دارایی‌ها یا تعهدات پیشین، چقدر رویکرد حرفه‌ای و محترمانه دارید؟',
        ],
      },
    ];

    const insertDim = db.prepare(
      'INSERT INTO assessment_dimensions (code, title_fa, description_fa, sort_order) VALUES (?, ?, ?, ?)'
    );
    const insertQ = db.prepare(
      'INSERT INTO assessment_questions (dimension_id, question_text, question_type, options_json, weight) VALUES (?, ?, ?, ?, ?)'
    );

    const standardOptions = JSON.stringify([
      { label: 'کاملاً آماده و شفاف (تسلط و توافق بالا)', score: 100 },
      { label: 'تا حد زیادی آماده (نیاز به گفتگوی تکمیلی)', score: 75 },
      { label: 'متوسط (نیازمند آموزش یا تمرین بیشتر)', score: 50 },
      { label: 'کم یا نامشخص (نیازمند بررسی تخصصی)', score: 25 },
    ]);

    dims.forEach((d, idx) => {
      const info = insertDim.run(d.code, d.title, d.desc, idx + 1);
      const dimId = Number(info.lastInsertRowid);
      d.questions.forEach((q) => {
        insertQ.run(dimId, q, 'choice', standardOptions, 1);
      });
    });
  }

  // Seed 12-Session Core Course + Additional Course
  const courseCount = (db.prepare('SELECT COUNT(*) as c FROM courses').get() as { c: number }).c;
  if (courseCount === 0) {
    const insertCourse = db.prepare(
      'INSERT INTO courses (title, description, instructor_name, duration_hours, is_core_12, price_toman) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const coreInfo = insertCourse.run(
      'دوره جامع ۱۲ جلسه‌ای آمادگی ازدواج پایدار',
      'مسیر آموزشی هسته‌ای طرح شامل خودشناسی، ارتباط مؤثر، مدیریت مالی، مرزهای خانوادگی، سلامت و حقوق خانواده همراه با آزمون پایان هر جلسه و گواهی معتبر.',
      'دکتر مریم شریفی و استاد محمدجواد حسینی',
      18,
      1,
      0
    );
    const coreId = Number(coreInfo.lastInsertRowid);

    const insertLesson = db.prepare(
      'INSERT INTO lessons (course_id, lesson_number, title, content_type, content_body, quiz_json, duration_minutes) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );

    const twelveLessons = [
      {
        title: 'جلسه ۱: خودشناسی و انگیزه‌های واقعی ازدواج',
        body: 'در این جلسه به تفکیک میان نیازهای عاطفی اصیل، فشارهای محیطی و معیارهای پایدار انتخاب همسر می‌پردازیم. تمرین مکتوب ارزش‌های سه‌گانه فردی بخش کلیدی این گام است.',
        q: 'مهم‌ترین نشانه انگیزه سالم برای ازدواج چیست؟',
        opts: ['رهایی از تنهایی یا فشار اطرافیان', 'آمادگی برای رشد متقابل، تعهد و مشارکت آگاهانه', 'هم‌سویی صرف در ظاهر'],
        ans: 1,
      },
      {
        title: 'جلسه ۲: شناخت سبک‌های دلبستگی و بلوغ هیجانی',
        body: 'آشنایی با سبک‌های دلبستگی ایمن، مضطرب و اجتنابی و چگونگی تنظیم هیجانات هنگام دوری، سوءتفاهم یا فشارهای کاری.',
        q: 'کدام رفتار بیانگر دلبستگی ایمن در رابطه است؟',
        opts: ['نیاز به تایید مداوم یا قهر طولانی', 'بیان شفاف نیازها همراه با احترام به استقلال طرف مقابل', 'انکار احساسات'],
        ans: 1,
      },
      {
        title: 'جلسه ۳: مهارت گوش دادن فعال و گفتگوی بدون خشونت',
        body: 'یادگیری الگوی چهارمرحله‌ای مشاهده، احساس، نیاز و درخواست بدون برچسب‌زنی و قضاوت در گفتگوهای حساس.',
        q: 'در گفتگوی سازنده هنگام اختلاف، کدام جمله صحیح‌تر است؟',
        opts: ['تو همیشه بی‌توجه هستی', 'وقتی قرار ما تغییر کرد احساس نگرانی کردم و نیاز به هماهنگی قبلی دارم', 'بحث فایده‌ای ندارد'],
        ans: 1,
      },
      {
        title: 'جلسه ۴: الگوهای حل تعارض و مدیریت خشم',
        body: 'شناخت چهار مانع مخرب رابطه (انتقاد، تحقیر، حالت تدافعی و دیوار کشیدن) و جایگزینی آن‌ها با ترمیم گفتگو.',
        q: 'در لحظه اوج عصبانیت بهترین اقدام توافق‌شده چیست؟',
        opts: ['ادامه بحث تا پیروزی یکی از طرفین', 'توقف کوتاه ۲۰ دقیقه‌ای با زمان بازگشت مشخص برای آرام‌سازی', 'ترک منزل بدون اطلاع'],
        ans: 1,
      },
      {
        title: 'جلسه ۵: سواد مالی، شفافیت و بودجه‌بندی مشترک',
        body: 'طراحی بودجه ماهانه خانوار، تفکیک هزینه‌های ثابت و متغیر، شفافیت دارایی‌ها و دیون پیش از عقد و مدیریت بحران مالی.',
        q: 'شفافیت مالی پیش از ازدواج شامل چه مواردی است؟',
        opts: ['اعلام دقیق درآمد، تعهدات، بدهی‌ها و الگوی پس‌انداز', 'فقط بیان مبلغ حقوق پایه', 'به تعویق انداختن گفتگو تا بعد از عقد'],
        ans: 0,
      },
      {
        title: 'جلسه ۶: نقش‌ها، اشتغال، تحصیل و تقسیم مسئولیت‌ها',
        body: 'توافق بر سر انتظارات واقعی از کار خانه، زمان کار حرفه‌ای، ادامه تحصیل و انعطاف در تقسیم کار بر اساس عدالت.',
        q: 'پایدارترین روش تقسیم مسئولیت‌ها در زندگی مشترک کدام است؟',
        opts: ['پیروی کورکورانه از کلیشه‌ها بدون گفتگو', 'توافق شفاف و بازنگری دوره‌ای بر اساس توان و زمان دو نفر', 'سپردن تمام امور به یک نفر'],
        ans: 1,
      },
      {
        title: 'جلسه ۷: مرزهای سالم با خانواده‌های مبدأ',
        body: 'ایجاد تعادل میان احترام، قدردانی و صله‌رحم با خانواده‌ها در کنار حفظ حریم و استقلال تصمیم‌گیری زوج.',
        q: 'در اختلاف نظر میان زوج، تصمیم نهایی چگونه باید گرفته شود؟',
        opts: ['در جمع خانواده بزرگ‌تر مطرح شود', 'در فضای خصوصی زوج حل‌وفصل و در صورت نیاز با مشاور معتمد بررسی شود', 'نادیده گرفته شود'],
        ans: 1,
      },
      {
        title: 'جلسه ۸: ارزش‌های فرهنگی، معنوی و سبک زندگی',
        body: 'گفتگو درباره باورهای دینی، ارزش‌های تربیتی آینده، حریم شبکه‌های اجتماعی، معاشرت‌ها و اوقات فراغت.',
        q: 'هنگام وجود تفاوت‌های جزئی در سبک زندگی چه راهکاری مؤثر است؟',
        opts: ['تلاش برای تغییر اجباری طرف مقابل', 'تعیین خطوط قرمز مشترک و انعطاف محترمانه در موارد فرعی', 'پنهان‌کاری'],
        ans: 1,
      },
      {
        title: 'جلسه ۹: سلامت جسمی، بهداشت و آمادگی والدگری',
        body: 'بررسی اهمیت آزمایش‌های پیش از ازدواج، سلامت روان و جسم، تغذیه، و تصمیم‌گیری آگاهانه درباره زمان و شرایط فرزندآوری.',
        q: 'تصمیم‌گیری درباره زمان فرزندآوری باید بر چه اساسی باشد؟',
        opts: ['فشار اطرافیان', 'آمادگی جسمی، روانی، مالی و توافق هر دو همسر', 'تصادف بدون برنامه‌ریزی'],
        ans: 1,
      },
      {
        title: 'جلسه ۱۰: آگاهی‌های حقوقی و شروط ضمن عقد',
        body: 'آشنایی کاربردی با حقوق قانونی خانواده، نحوه تنظیم محترمانه شروط ضمن عقد (حق تحصیل، اشتغال، مسکن و وکالت‌های متعادل).',
        q: 'هدف اصلی از گفتگوی حقوقی پیش از ازدواج چیست؟',
        opts: ['ایجاد فضای بی‌اعتمادی', 'پیشگیری از ابهام‌های آینده با شفافیت و احترام متقابل', 'جایگزینی مشاوره روانشناسی'],
        ans: 1,
      },
      {
        title: 'جلسه ۱۱: تدوین نقشه زندگی مشترک (Life Plan)',
        body: 'جمع‌بندی توافقات مسکن، شغل، اقتصاد، آموزش و روابط در قالب یک سند راهنمای مشترک قابل بازنگری سالانه.',
        q: 'ماهیت نقشه زندگی مشترک در این سامانه چیست؟',
        opts: ['یک سند آموزشی و توافق راهنما برای بازنگری دوره‌ای زوجین', 'جایگزین سند رسمی ازدواج', 'قرارداد غیرقابل تغییر'],
        ans: 0,
      },
      {
        title: 'جلسه ۱۲: مراقبت پس از ازدواج و پایش پنج‌ساله',
        body: 'آشنایی با چالش‌های سال اول تا پنجم ازدواج، نشانه‌های هشدار زودهنگام بحران و زمان مناسب مراجعه به مشاور.',
        q: 'بهترین زمان مراجعه به مشاور خانواده چه زمانی است؟',
        opts: ['فقط پس از بروز بحران شدید', 'در سال‌های اول برای پیشگیری و به محض مشاهده تعارض‌های تکراری', 'هرگز لازم نیست'],
        ans: 1,
      },
    ];

    twelveLessons.forEach((l, i) => {
      insertLesson.run(
        coreId,
        i + 1,
        l.title,
        'text',
        l.body,
        JSON.stringify([{ question: l.q, options: l.opts, correctIndex: l.ans }]),
        45
      );
    });

    const familyCourse = insertCourse.run(
      'دوره ۶ قسمتی هم‌افزایی و آموزش خانواده‌های طرفین',
      'ویژه والدین و بستگان نزدیک برای تقویت حمایت عاطفی سالم، پرهیز از مداخلات تنش‌زا و همراهی خردمندانه با زوج جوان.',
      'دکتر سارا احمدی‌پور',
      6,
      0,
      0
    );
    const famCourseId = Number(familyCourse.lastInsertRowid);
    [
      'بخش ۱: نقش حمایتی والدین بدون تصاحب تصمیم‌گیری زوج',
      'بخش ۲: مرزهای مالی و شفافیت در کمک‌های اقتصادی خانواده',
      'بخش ۳: آداب میزبانی و تعادل معاشرت بین دو خانواده',
      'بخش ۴: مدیریت سوءتفاهم‌های بین‌نسلی در سال اول ازدواج',
      'بخش ۵: حمایت عاطفی در دوران بحران یا فشار شغلی زوج',
      'بخش ۶: احترام به حریم خصوصی و رازداری خانوادگی',
    ].forEach((title, idx) => {
      insertLesson.run(
        famCourseId,
        idx + 1,
        title,
        'text',
        'محتوای آموزشی ویژه خانواده‌ها با هدف ایجاد فضای امن، احترام متقابل و تفکیک نقش والدین از زوج جدید.',
        JSON.stringify([
          {
            question: 'اصلی‌ترین وظیفه والدین پس از شروع زندگی مشترک فرزندان چیست؟',
            options: [
              'مدیریت جزئیات روزمره زوج',
              'حمایت خردمندانه و احترام به استقلال تصمیم‌گیری زوج',
              'قضاوت مداوم طرف مقابل',
            ],
            correctIndex: 1,
          },
        ]),
        30
      );
    });
  }

  // Seed Specialists using generated portraits
  const specCount = (db.prepare('SELECT COUNT(*) as c FROM specialists').get() as { c: number }).c;
  if (specCount === 0) {
    const insertSpec = db.prepare(
      `INSERT INTO specialists (full_name, specialty, domain_code, license_number, bio, avatar_url, fee_toman, available_slots_json, is_verified)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    insertSpec.run(
      'دکتر مریم شریفی',
      'روانشناس بالینی و مشاور پیش از ازدواج',
      'psychology',
      'نظام روانشناسی ۱۴۸۲۹',
      'دکتری روانشناسی خانواده با ۱۲ سال سابقه ارزیابی شخصیت، زوج‌درمانی هیجان‌مدار و مداخله در تعارض‌های پیش از عقد.',
      '/src/assets/images/specialist_portrait_1_1795726654357.jpg',
      650000,
      JSON.stringify(['شنبه ۱۰:۰۰ تا ۱۱:۰۰', 'دوشنبه ۱۶:۰۰ تا ۱۷:۰۰', 'چهارشنبه ۱۱:۳۰ تا ۱۲:۳۰'])
    );
    insertSpec.run(
      'استاد محمدجواد حسینی',
      'مشاور حقوقی خانواده و وکیل پایه یک',
      'legal',
      'پروانه وکالت ۹۳۴۲',
      'کارشناس ارشد حقوق خصوصی و مشاور تنظیم شروط ضمن عقد، شفاف‌سازی تعهدات مدنی و حمایت حقوقی در بحران‌های خانوادگی.',
      '/src/assets/images/specialist_portrait_2_1795726655109.jpg',
      700000,
      JSON.stringify(['یکشنبه ۱۴:۰۰ تا ۱۵:۰۰', 'سه‌شنبه ۱۷:۰۰ تا ۱۸:۰۰', 'پنج‌شنبه ۱۰:۳۰ تا ۱۱:۳۰'])
    );
    insertSpec.run(
      'دکتر زهرا کاظمی',
      'پزشک و مشاور سلامت خانواده',
      'health',
      'نظام پزشکی ۱۰۵۸۲۱',
      'متخصص پزشکی اجتماعی با تمرکز بر سلامت جسمی زوجین، مشاوره بهداشت باروری و سبک زندگی سالم خانواده.',
      '/src/assets/images/specialist_portrait_1_1795726654357.jpg',
      550000,
      JSON.stringify(['شنبه ۱۶:۰۰ تا ۱۷:۰۰', 'سه‌شنبه ۱۰:۰۰ تا ۱۱:۰۰'])
    );
    insertSpec.run(
      'سرکار خانم نرگس رضایی',
      'مددکار اجتماعی و ارزیاب حمایت اقتصادی',
      'social_work',
      'پروانه مددکاری ۵۱۲۰',
      'مسئول بررسی وضعیت معیشتی زوج‌های نیازمند، هماهنگی با خیرین مسکن و جهیزیه و پیگیری اشتغال پایدار.',
      '/src/assets/images/specialist_portrait_1_1795726654357.jpg',
      400000,
      JSON.stringify(['یکشنبه ۰۹:۳۰ تا ۱۰:۳۰', 'چهارشنبه ۱۵:۰۰ تا ۱۶:۰۰'])
    );
  }

  // Seed Sponsors for Economic Support module
  const sponsorCount = (db.prepare('SELECT COUNT(*) as c FROM sponsors').get() as { c: number }).c;
  if (sponsorCount === 0) {
    const insertSponsor = db.prepare(
      'INSERT INTO sponsors (name, sponsor_type, support_categories_json, total_budget_toman, allocated_toman, conditions_text) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertSponsor.run(
      'بنیاد نیکوکاری مهر خانواده',
      'مؤسسه خیریه ثبت‌شده',
      JSON.stringify(['لوازم ضروری منزل', 'کمک‌هزینه مراسم ساده']),
      2500000000,
      450000000,
      'تکمیل دوره ۱۲ جلسه‌ای آمادگی ازدواج و تایید مددکار اجتماعی'
    );
    insertSponsor.run(
      'صندوق قرض‌الحسنه پیوند پایدار',
      'صندوق حمایتی',
      JSON.stringify(['ودیعه مسکن', 'وام اشتغال زوجین']),
      5000000000,
      1200000000,
      'تایید وضعیت ارزیابی و ارائه برنامه مالی مشترک در نقشه زندگی'
    );
    insertSponsor.run(
      'جمعیت خیرین سلامت و مشاوره',
      'حامی خدمات تخصصی',
      JSON.stringify(['یارانه جلسات مشاوره', 'بسته سلامت پیش از ازدواج']),
      800000000,
      180000000,
      'اولویت با زوج‌های دهک ۱ تا ۴ بر اساس ارزیابی مددکاری'
    );
  }

  // Seed System Settings
  const settingCount = (db.prepare('SELECT COUNT(*) as c FROM system_settings').get() as { c: number }).c;
  if (settingCount === 0) {
    const insertSetting = db.prepare('INSERT INTO system_settings (key, value) VALUES (?, ?)');
    insertSetting.run('platform_name', 'همراه ازدواج پایدار');
    insertSetting.run('currency_unit', 'تومان');
    insertSetting.run('calendar_type', 'هجری شمسی');
    insertSetting.run('support_email', 'support@hamrah-ezdevaj.ir');
    insertSetting.run('support_phone', '021-88901234');
    insertSetting.run('max_failed_login_attempts', '5');
    insertSetting.run('followup_years', '5');
  }
}
