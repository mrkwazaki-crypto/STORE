import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import { Router, type Request, type Response } from 'express';
import {
  computeTotpCode,
  decryptSensitive,
  encryptSensitive,
  extractClientIp,
  generateTotpSecret,
  hashPassword,
  logAudit,
  requireAuth,
  requireRoles,
  signToken,
  verifyPassword,
  verifyToken,
  verifyTotpCode,
  type AuthenticatedRequest,
} from './security.ts';

function isValidMobile(mobile: string): boolean {
  return /^09\d{9}$/.test(mobile.trim());
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function isStrongPassword(password: string): boolean {
  return password.length >= 8 && /[a-zA-Z]/.test(password) && /\d/.test(password);
}

function generateCaseCode(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function computeRiskLevel(scorePercent: number): string {
  if (scorePercent >= 80) return 'سبز';
  if (scorePercent >= 60) return 'زرد';
  if (scorePercent >= 40) return 'نارنجی';
  return 'قرمز';
}

function getAutoReferralTarget(category: string, severity: string): string {
  if (category.includes('خشونت')) {
    return 'مراکز تخصصی حمایت و مداخله قانونی (پروتکل ایمنی فوری)';
  }
  if (category.includes('اعتیاد')) {
    return 'مرکز تخصصی درمان و مشاوره اعتیاد و خانواده';
  }
  if (category.includes('حقوقی') || category.includes('مالی شدید')) {
    return 'وکیل پایه یک و مشاور حقوقی خانواده';
  }
  if (severity === 'قرمز' || severity === 'نارنجی') {
    return 'زوج‌درمانگر ارشد و روانشناس بالینی';
  }
  return 'مشاور راهنمای خانواده جهت جلسه پیشگیرانه';
}

export function createApiRouter(db: Database.Database): Router {
  const router = Router();
  const authMiddleware = requireAuth(db);

  // Health & API Docs
  router.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'همراه ازدواج پایدار', timestamp: new Date().toISOString() });
  });

  router.get('/docs', (_req: Request, res: Response) => {
    res.json({
      openapi: '3.0.3',
      info: { title: 'Hamrah Ezdevaj Paydar API', version: '1.0.0' },
      endpoints: [
        'POST /api/v1/auth/register',
        'POST /api/v1/auth/login',
        'POST /api/v1/auth/password/forgot',
        'POST /api/v1/auth/password/reset',
        'GET /api/v1/auth/admin/status',
        'POST /api/v1/auth/admin/claim',
        'POST /api/v1/auth/admin/login',
        'POST /api/v1/auth/admin/verify-mfa',
        'POST /api/v1/auth/admin/change-password',
        'GET /api/v1/cases/my',
        'PUT /api/v1/cases/intake',
        'GET /api/v1/assessments/dimensions',
        'POST /api/v1/assessments/submit',
        'GET /api/v1/courses',
        'POST /api/v1/courses/:id/enroll',
        'POST /api/v1/courses/:id/lessons/:lessonId/complete',
        'GET /api/v1/couple',
        'POST /api/v1/couple/create',
        'POST /api/v1/couple/join',
        'POST /api/v1/couple/sessions',
        'GET /api/v1/life-plan',
        'PUT /api/v1/life-plan/:topicKey',
        'GET /api/v1/family',
        'POST /api/v1/family',
        'GET /api/v1/specialists',
        'GET /api/v1/appointments',
        'POST /api/v1/appointments',
        'GET /api/v1/support/my',
        'POST /api/v1/support/request',
        'GET /api/v1/payments/my',
        'POST /api/v1/payments/:id/pay',
        'GET /api/v1/followups',
        'POST /api/v1/followups',
        'GET /api/v1/crisis',
        'POST /api/v1/crisis',
        'GET /api/v1/admin/overview',
      ],
    });
  });

  // Public overview (non-PII summary for landing page)
  router.get('/public/overview', (_req: Request, res: Response) => {
    const courses = db
      .prepare('SELECT id, title, description, instructor_name, duration_hours, is_core_12 FROM courses WHERE is_active = 1')
      .all();
    const specialists = db
      .prepare('SELECT id, full_name, specialty, domain_code, license_number, bio, avatar_url, fee_toman FROM specialists WHERE is_verified = 1')
      .all();
    const dimensionsCount = (db.prepare('SELECT COUNT(*) as c FROM assessment_dimensions').get() as { c: number }).c;
    const casesCount = (db.prepare('SELECT COUNT(*) as c FROM individual_cases').get() as { c: number }).c;
    res.json({ courses, specialists, stats: { dimensionsCount, casesCount } });
  });

  // ==========================================
  // ADMIN ISOLATED AUTH (/admin & /panel)
  // ==========================================

  router.get('/auth/admin/status', (_req: Request, res: Response) => {
    const admin = db
      .prepare("SELECT id, password_hash, mfa_enabled FROM users WHERE LOWER(username) = 'ostad firozi'")
      .get() as { id: number; password_hash: string | null; mfa_enabled: number } | undefined;

    const envBootstrapSet = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE && process.env.ADMIN_BOOTSTRAP_PASSCODE.trim().length > 0);
    const needsClaim = Boolean(admin && !admin.password_hash && !envBootstrapSet);
    res.json({
      needsClaim,
      bootstrapEnvActive: envBootstrapSet && Boolean(admin && !admin.password_hash),
      usernameHint: 'ostad firozi',
    });
  });

  router.post('/auth/admin/claim', async (req: Request, res: Response) => {
    const ip = extractClientIp(req);
    const envBootstrapSet = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE && process.env.ADMIN_BOOTSTRAP_PASSCODE.trim().length > 0);
    if (envBootstrapSet) {
      res.status(403).json({ error: 'حساب مدیر با رمز اولیه محیطی پیکربندی شده است. از فرم ورود استفاده کنید.' });
      return;
    }

    const admin = db
      .prepare(
        `SELECT u.id, u.username, u.password_hash, r.name as role_name
         FROM users u JOIN roles r ON u.role_id = r.id
         WHERE LOWER(u.username) = 'ostad firozi'`
      )
      .get() as { id: number; username: string; password_hash: string | null; role_name: string } | undefined;

    if (!admin || admin.password_hash) {
      logAudit(db, {
        actorUsername: 'anonymous',
        action: 'ADMIN_CLAIM_REJECTED',
        resourceType: 'admin_auth',
        details: 'تلاش نامعتبر برای ثبت مجدد حساب مدیر ارشد',
        ipAddress: ip,
        severity: 'warning',
      });
      res.status(403).json({ error: 'حساب مدیر ارشد قبلاً فعال‌سازی شده است.' });
      return;
    }

    const { password, confirmPassword } = req.body as { password?: string; confirmPassword?: string };
    if (!password || !isStrongPassword(password)) {
      res.status(400).json({ error: 'رمز عبور باید حداقل ۸ کاراکتر و شامل حروف انگلیسی و عدد باشد.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'تکرار رمز عبور مطابقت ندارد.' });
      return;
    }

    const passwordHash = await hashPassword(password);
    const totpSecret = generateTotpSecret();
    const recoveryCodes = Array.from({ length: 5 }, () =>
      crypto.randomBytes(4).toString('hex').toUpperCase()
    );
    const hashedRecoveryCodes = await Promise.all(recoveryCodes.map((c) => hashPassword(c)));

    const claimTx = db.transaction(() => {
      const current = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(admin.id) as {
        password_hash: string | null;
      };
      if (current.password_hash) {
        throw new Error('ALREADY_CLAIMED');
      }
      db.prepare(
        `UPDATE users
         SET password_hash = ?, mfa_enabled = 1, mfa_secret = ?, recovery_codes_json = ?, must_change_password = 0
         WHERE id = ?`
      ).run(passwordHash, totpSecret, JSON.stringify(hashedRecoveryCodes), admin.id);
    });

    try {
      claimTx();
    } catch {
      res.status(403).json({ error: 'حساب مدیر ارشد قبلاً فعال‌سازی شده است.' });
      return;
    }

    logAudit(db, {
      actorId: admin.id,
      actorUsername: admin.username,
      action: 'ADMIN_CLAIMED_AND_MFA_CONFIGURED',
      resourceType: 'users',
      resourceId: admin.id,
      details: 'فعال‌سازی اولیه حساب مدیر اصلی سیستم و تنظیم احراز هویت دو مرحله‌ای',
      ipAddress: ip,
      severity: 'info',
    });

    const mfaChallengeToken = signToken(
      { sub: admin.id, username: admin.username, role: admin.role_name, type: 'mfa_challenge' },
      300
    );

    res.json({
      mfaChallengeToken,
      totpSecret,
      recoveryCodes,
      initialCodePreview: computeTotpCode(totpSecret),
      message: 'حساب مدیر ارشد فعال شد. کلید تایید دو مرحله‌ای و کدهای بازیابی را ذخیره کرده و کد ۶ رقمی را تایید کنید.',
    });
  });

  router.post('/auth/admin/login', async (req: Request, res: Response) => {
    const ip = extractClientIp(req);
    const { username, password } = req.body as { username?: string; password?: string };

    if (!username || !password) {
      res.status(400).json({ error: 'نام کاربری و رمز عبور الزامی است.' });
      return;
    }

    if (username.trim().toLowerCase() !== 'ostad firozi') {
      logAudit(db, {
        actorUsername: username.trim(),
        action: 'ADMIN_LOGIN_DENIED_USERNAME',
        resourceType: 'admin_auth',
        details: 'تلاش ورود به پنل مدیر اصلی با شناسه غیرمجاز',
        ipAddress: ip,
        severity: 'warning',
      });
      res.status(401).json({ error: 'نام کاربری یا رمز عبور نامعتبر است.' });
      return;
    }

    const admin = db
      .prepare(
        `SELECT u.*, r.name as role_name
         FROM users u JOIN roles r ON u.role_id = r.id
         WHERE LOWER(u.username) = 'ostad firozi'`
      )
      .get() as
      | {
          id: number;
          username: string;
          password_hash: string | null;
          role_name: string;
          mfa_secret: string | null;
          must_change_password: number;
          failed_attempts: number;
          locked_until: number | null;
        }
      | undefined;

    if (!admin) {
      res.status(401).json({ error: 'حساب مدیر یافت نشد.' });
      return;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (admin.locked_until && admin.locked_until > nowSec) {
      const waitSeconds = admin.locked_until - nowSec;
      res.status(429).json({
        error: `حساب به دلیل تلاش‌های ناموفق موقتاً قفل شده است. لطفاً ${waitSeconds} ثانیه دیگر تلاش کنید.`,
      });
      return;
    }

    const envBootstrap = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
    let valid = false;
    let isBootstrapLogin = false;

    if (!admin.password_hash && envBootstrap) {
      const candidateBuf = Buffer.from(password);
      const envBuf = Buffer.from(envBootstrap);
      if (candidateBuf.length === envBuf.length && crypto.timingSafeEqual(candidateBuf, envBuf)) {
        valid = true;
        isBootstrapLogin = true;
      }
    } else if (admin.password_hash) {
      valid = await verifyPassword(password, admin.password_hash);
    }

    if (!valid) {
      const nextAttempts = admin.failed_attempts + 1;
      let lockUntil: number | null = null;
      if (nextAttempts >= 5) {
        const lockSeconds = Math.min(900, 60 * Math.pow(2, nextAttempts - 5));
        lockUntil = nowSec + lockSeconds;
      }
      db.prepare('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?').run(
        nextAttempts,
        lockUntil,
        admin.id
      );
      logAudit(db, {
        actorId: admin.id,
        actorUsername: admin.username,
        action: 'ADMIN_LOGIN_FAILED',
        resourceType: 'admin_auth',
        resourceId: admin.id,
        details: `تلاش ناموفق ورود مدیر (تعداد: ${nextAttempts})`,
        ipAddress: ip,
        severity: nextAttempts >= 5 ? 'critical' : 'warning',
      });
      res.status(401).json({ error: 'نام کاربری یا رمز عبور نامعتبر است.' });
      return;
    }

    // Reset failed attempts
    db.prepare('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?').run(admin.id);

    if (isBootstrapLogin) {
      // Generate MFA secret & recovery codes, require immediate password change before session
      const totpSecret = generateTotpSecret();
      const recoveryCodes = Array.from({ length: 5 }, () =>
        crypto.randomBytes(4).toString('hex').toUpperCase()
      );
      const hashedRecoveryCodes = await Promise.all(recoveryCodes.map((c) => hashPassword(c)));
      db.prepare(
        'UPDATE users SET mfa_secret = ?, recovery_codes_json = ?, must_change_password = 1 WHERE id = ?'
      ).run(totpSecret, JSON.stringify(hashedRecoveryCodes), admin.id);

      const passwordChangeToken = signToken(
        { sub: admin.id, username: admin.username, role: admin.role_name, type: 'password_change' },
        600
      );
      res.json({
        requiresPasswordChange: true,
        passwordChangeToken,
        totpSecret,
        recoveryCodes,
        initialCodePreview: computeTotpCode(totpSecret),
      });
      return;
    }

    const mfaChallengeToken = signToken(
      { sub: admin.id, username: admin.username, role: admin.role_name, type: 'mfa_challenge' },
      300
    );

    logAudit(db, {
      actorId: admin.id,
      actorUsername: admin.username,
      action: 'ADMIN_PASSWORD_VERIFIED',
      resourceType: 'admin_auth',
      resourceId: admin.id,
      details: 'رمز عبور مدیر تایید شد؛ در انتظار تایید کد دو مرحله‌ای MFA',
      ipAddress: ip,
      severity: 'info',
    });

    res.json({
      requiresMfa: true,
      mfaChallengeToken,
    });
  });

  router.post('/auth/admin/change-password', async (req: Request, res: Response) => {
    const ip = extractClientIp(req);
    const { passwordChangeToken, newPassword, confirmPassword } = req.body as {
      passwordChangeToken?: string;
      newPassword?: string;
      confirmPassword?: string;
    };

    if (!passwordChangeToken) {
      res.status(401).json({ error: 'توکن تغییر رمز الزامی است.' });
      return;
    }
    const payload = verifyToken(passwordChangeToken);
    if (!payload || payload.type !== 'password_change') {
      res.status(401).json({ error: 'توکن تغییر رمز منقضی یا نامعتبر است.' });
      return;
    }
    if (!newPassword || !isStrongPassword(newPassword) || newPassword !== confirmPassword) {
      res.status(400).json({ error: 'رمز عبور جدید باید حداقل ۸ کاراکتر شامل حروف و عدد بوده و با تکرار آن یکسان باشد.' });
      return;
    }

    const newHash = await hashPassword(newPassword);
    db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?').run(
      newHash,
      payload.sub
    );

    logAudit(db, {
      actorId: payload.sub,
      actorUsername: payload.username,
      action: 'ADMIN_BOOTSTRAP_PASSWORD_CHANGED',
      resourceType: 'users',
      resourceId: payload.sub,
      details: 'تغییر اجباری رمز عبور اولیه مدیر انجام شد.',
      ipAddress: ip,
      severity: 'info',
    });

    const mfaChallengeToken = signToken(
      { sub: payload.sub, username: payload.username, role: payload.role, type: 'mfa_challenge' },
      300
    );
    res.json({ requiresMfa: true, mfaChallengeToken });
  });

  router.post('/auth/admin/verify-mfa', async (req: Request, res: Response) => {
    const ip = extractClientIp(req);
    const { mfaChallengeToken, code } = req.body as { mfaChallengeToken?: string; code?: string };

    if (!mfaChallengeToken || !code) {
      res.status(400).json({ error: 'کد تایید دو مرحله‌ای الزامی است.' });
      return;
    }

    const payload = verifyToken(mfaChallengeToken);
    if (!payload || payload.type !== 'mfa_challenge') {
      res.status(401).json({ error: 'نشست تایید دو مرحله‌ای منقضی شده است.' });
      return;
    }

    const admin = db
      .prepare(
        `SELECT u.id, u.username, u.full_name, u.email, u.mfa_secret, u.recovery_codes_json, r.name as role_name, r.label_fa as role_label
         FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ?`
      )
      .get(payload.sub) as
      | {
          id: number;
          username: string;
          full_name: string;
          email: string;
          mfa_secret: string | null;
          recovery_codes_json: string | null;
          role_name: string;
          role_label: string;
        }
      | undefined;

    if (!admin || !admin.mfa_secret) {
      res.status(403).json({ error: 'تنظیمات MFA یافت نشد.' });
      return;
    }

    const trimmed = code.trim().toUpperCase();
    let verified = verifyTotpCode(admin.mfa_secret, trimmed);

    if (!verified && admin.recovery_codes_json) {
      const storedHashes = JSON.parse(admin.recovery_codes_json) as string[];
      for (let i = 0; i < storedHashes.length; i++) {
        if (await verifyPassword(trimmed, storedHashes[i])) {
          verified = true;
          storedHashes.splice(i, 1);
          db.prepare('UPDATE users SET recovery_codes_json = ? WHERE id = ?').run(
            JSON.stringify(storedHashes),
            admin.id
          );
          break;
        }
      }
    }

    if (!verified) {
      logAudit(db, {
        actorId: admin.id,
        actorUsername: admin.username,
        action: 'ADMIN_MFA_FAILED',
        resourceType: 'admin_auth',
        resourceId: admin.id,
        details: 'کد دو مرحله‌ای نامعتبر وارد شد.',
        ipAddress: ip,
        severity: 'warning',
      });
      res.status(401).json({ error: 'کد تایید دو مرحله‌ای یا کد بازیابی نادرست است.' });
      return;
    }

    const accessToken = signToken(
      { sub: admin.id, username: admin.username, role: admin.role_name, type: 'session' },
      3600
    );

    logAudit(db, {
      actorId: admin.id,
      actorUsername: admin.username,
      action: 'ADMIN_LOGIN_SUCCESS',
      resourceType: 'admin_auth',
      resourceId: admin.id,
      details: 'ورود موفق مدیر اصلی سیستم با احراز هویت دو مرحله‌ای',
      ipAddress: ip,
      severity: 'info',
    });

    res.json({
      token: accessToken,
      user: {
        id: admin.id,
        username: admin.username,
        fullName: admin.full_name,
        email: admin.email,
        role: admin.role_name,
        roleLabel: admin.role_label,
      },
    });
  });

  // ==========================================
  // STANDARD USER & SPECIALIST AUTH
  // ==========================================

  router.post('/auth/register', async (req: Request, res: Response) => {
    const ip = extractClientIp(req);
    const { fullName, email, mobile, password, acceptPrivacy, acceptTerms, acceptInformedConsent } = req.body as {
      fullName?: string;
      email?: string;
      mobile?: string;
      password?: string;
      acceptPrivacy?: boolean;
      acceptTerms?: boolean;
      acceptInformedConsent?: boolean;
    };

    if (!fullName || fullName.trim().length < 3) {
      res.status(400).json({ error: 'نام و نام خانوادگی معتبر وارد کنید.' });
      return;
    }
    if (!email || !isValidEmail(email)) {
      res.status(400).json({ error: 'نشانی ایمیل معتبر نیست.' });
      return;
    }
    if (!mobile || !isValidMobile(mobile)) {
      res.status(400).json({ error: 'شماره موبایل باید با ۰۹ شروع شده و ۱۱ رقم باشد.' });
      return;
    }
    if (!password || !isStrongPassword(password)) {
      res.status(400).json({ error: 'رمز عبور باید حداقل ۸ کاراکتر و ترکیبی از حروف انگلیسی و عدد باشد.' });
      return;
    }
    if (!acceptPrivacy || !acceptTerms || !acceptInformedConsent) {
      res.status(400).json({ error: 'تایید قوانین سامانه، سیاست محرمانگی و رضایت آگاهانه الزامی است.' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanMobile = mobile.trim();
    const existing = db
      .prepare('SELECT id FROM users WHERE email = ? OR mobile = ? OR username = ?')
      .get(cleanEmail, cleanMobile, cleanMobile);
    if (existing) {
      res.status(409).json({ error: 'کاربری با این ایمیل یا شماره موبایل قبلاً ثبت‌نام کرده است.' });
      return;
    }

    const applicantRole = db.prepare("SELECT id, label_fa FROM roles WHERE name = 'applicant'").get() as {
      id: number;
      label_fa: string;
    };
    const passwordHash = await hashPassword(password);

    const userId = db.transaction(() => {
      const uRes = db
        .prepare(
          `INSERT INTO users (username, full_name, email, mobile, password_hash, role_id, email_verified, mobile_verified)
           VALUES (?, ?, ?, ?, ?, ?, 1, 1)`
        )
        .run(cleanMobile, fullName.trim(), cleanEmail, cleanMobile, passwordHash, applicantRole.id);
      const id = Number(uRes.lastInsertRowid);

      db.prepare('INSERT INTO profiles (user_id) VALUES (?)').run(id);
      db.prepare('INSERT INTO consents (user_id, consent_type, ip_address) VALUES (?, ?, ?)').run(
        id,
        'privacy_and_informed_consent',
        ip
      );

      db.prepare(
        `INSERT INTO individual_cases (user_id, case_code, goal, status, is_draft)
         VALUES (?, ?, '', 'تکمیل فرم پذیرش', 1)`
      ).run(id, generateCaseCode('IND'));

      db.prepare(
        `INSERT INTO notifications (user_id, title, body, category)
         VALUES (?, ?, ?, ?)`
      ).run(
        id,
        'خوش آمدید به همراه ازدواج پایدار',
        'حساب و پرونده اولیه شما ایجاد شد. برای شروع مسیر، فرم پذیرش و ارزیابی هفت‌گانه را تکمیل کنید.',
        'پذیرش'
      );

      return id;
    })();

    logAudit(db, {
      actorId: userId,
      actorUsername: cleanMobile,
      action: 'USER_REGISTERED',
      resourceType: 'users',
      resourceId: userId,
      details: 'ثبت‌نام متقاضی جدید و ایجاد پرونده فردی اولیه با ثبت رضایت آگاهانه',
      ipAddress: ip,
    });

    const token = signToken(
      { sub: userId, username: cleanMobile, role: 'applicant', type: 'session' },
      3600 * 4
    );

    res.status(201).json({
      token,
      user: {
        id: userId,
        username: cleanMobile,
        fullName: fullName.trim(),
        email: cleanEmail,
        mobile: cleanMobile,
        role: 'applicant',
        roleLabel: applicantRole.label_fa,
      },
    });
  });

  router.post('/auth/login', async (req: Request, res: Response) => {
    const ip = extractClientIp(req);
    const { identifier, password } = req.body as { identifier?: string; password?: string };

    if (!identifier || !password) {
      res.status(400).json({ error: 'شناسه کاربری (ایمیل یا موبایل) و رمز عبور را وارد کنید.' });
      return;
    }

    const clean = identifier.trim().toLowerCase();
    // Strictly block super_admin login from public user login form
    if (clean === 'ostad firozi') {
      res.status(403).json({ error: 'ورود مدیر ارشد از طریق درگاه عمومی مجاز نیست.' });
      return;
    }

    const user = db
      .prepare(
        `SELECT u.*, r.name as role_name, r.label_fa as role_label
         FROM users u JOIN roles r ON u.role_id = r.id
         WHERE LOWER(u.email) = ? OR u.mobile = ? OR LOWER(u.username) = ?`
      )
      .get(clean, identifier.trim(), clean) as
      | {
          id: number;
          username: string;
          full_name: string;
          email: string;
          mobile: string;
          password_hash: string | null;
          role_name: string;
          role_label: string;
          specialist_domain: string | null;
          is_active: number;
          failed_attempts: number;
          locked_until: number | null;
        }
      | undefined;

    if (!user || user.role_name === 'super_admin') {
      res.status(401).json({ error: 'اطلاعات ورود صحیح نیست.' });
      return;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (user.locked_until && user.locked_until > nowSec) {
      res.status(429).json({
        error: `حساب شما موقتاً قفل است. لطفاً ${user.locked_until - nowSec} ثانیه صبر کنید.`,
      });
      return;
    }

    if (!user.is_active || !user.password_hash) {
      res.status(403).json({ error: 'حساب کاربری غیرفعال است.' });
      return;
    }

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      const nextAttempts = user.failed_attempts + 1;
      const lockUntil = nextAttempts >= 5 ? nowSec + Math.min(900, 60 * Math.pow(2, nextAttempts - 5)) : null;
      db.prepare('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?').run(
        nextAttempts,
        lockUntil,
        user.id
      );
      logAudit(db, {
        actorId: user.id,
        actorUsername: user.username,
        action: 'USER_LOGIN_FAILED',
        resourceType: 'auth',
        resourceId: user.id,
        details: `ورود ناموفق (تلاش ${nextAttempts})`,
        ipAddress: ip,
        severity: nextAttempts >= 5 ? 'warning' : 'info',
      });
      res.status(401).json({ error: 'شناسه کاربری یا رمز عبور نادرست است.' });
      return;
    }

    db.prepare('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?').run(user.id);

    const token = signToken(
      {
        sub: user.id,
        username: user.username,
        role: user.role_name,
        specialistDomain: user.specialist_domain,
        type: 'session',
      },
      3600 * 4
    );

    logAudit(db, {
      actorId: user.id,
      actorUsername: user.username,
      action: 'USER_LOGIN_SUCCESS',
      resourceType: 'auth',
      resourceId: user.id,
      details: 'ورود موفق به سامانه',
      ipAddress: ip,
    });

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.full_name,
        email: user.email,
        mobile: user.mobile,
        role: user.role_name,
        roleLabel: user.role_label,
        specialistDomain: user.specialist_domain,
      },
    });
  });

  router.post('/auth/password/forgot', async (req: Request, res: Response) => {
    const { email } = req.body as { email?: string };
    if (!email || !isValidEmail(email)) {
      res.status(400).json({ error: 'ایمیل معتبر وارد کنید.' });
      return;
    }
    const user = db
      .prepare("SELECT u.id, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE LOWER(u.email) = ?")
      .get(email.trim().toLowerCase()) as { id: number; role_name: string } | undefined;

    if (user && user.role_name !== 'super_admin') {
      const code = crypto.randomInt(100000, 999999).toString();
      const tokenHash = await hashPassword(code);
      const expiresAt = Math.floor(Date.now() / 1000) + 900;
      db.prepare('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)').run(
        user.id,
        tokenHash,
        expiresAt
      );
      logAudit(db, {
        actorId: user.id,
        actorUsername: email.trim().toLowerCase(),
        action: 'PASSWORD_RESET_REQUESTED',
        resourceType: 'auth',
        resourceId: user.id,
        details: 'درخواست کد بازیابی یکبارمصرف رمز عبور',
        ipAddress: extractClientIp(req),
      });
      res.json({
        message: 'کد یکبارمصرف بازیابی به ایمیل شما ارسال شد (در حالت آزمایشی کد در پیامک شبیه‌سازی صادر گردید).',
        sandboxCode: process.env.NODE_ENV !== 'production' ? code : undefined,
      });
      return;
    }
    res.json({ message: 'در صورت وجود حساب، لینک یا کد بازیابی ارسال خواهد شد.' });
  });

  router.post('/auth/password/reset', async (req: Request, res: Response) => {
    const { email, code, newPassword } = req.body as {
      email?: string;
      code?: string;
      newPassword?: string;
    };
    if (!email || !code || !newPassword || !isStrongPassword(newPassword)) {
      res.status(400).json({ error: 'ایمیل، کد بازیابی و رمز جدید معتبر (حداقل ۸ کاراکتر شامل حرف و عدد) الزامی است.' });
      return;
    }
    const user = db
      .prepare('SELECT id, username FROM users WHERE LOWER(email) = ?')
      .get(email.trim().toLowerCase()) as { id: number; username: string } | undefined;
    if (!user) {
      res.status(400).json({ error: 'کد بازیابی نامعتبر یا منقضی شده است.' });
      return;
    }
    const resetRow = db
      .prepare(
        'SELECT id, token_hash, expires_at FROM password_resets WHERE user_id = ? AND used = 0 ORDER BY id DESC LIMIT 1'
      )
      .get(user.id) as { id: number; token_hash: string; expires_at: number } | undefined;

    const nowSec = Math.floor(Date.now() / 1000);
    if (!resetRow || resetRow.expires_at < nowSec || !(await verifyPassword(code.trim(), resetRow.token_hash))) {
      res.status(400).json({ error: 'کد بازیابی نامعتبر یا منقضی شده است.' });
      return;
    }

    const newHash = await hashPassword(newPassword);
    db.prepare('UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?').run(
      newHash,
      user.id
    );
    db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(resetRow.id);

    logAudit(db, {
      actorId: user.id,
      actorUsername: user.username,
      action: 'PASSWORD_RESET_COMPLETED',
      resourceType: 'auth',
      resourceId: user.id,
      details: 'تغییر رمز عبور از طریق کد بازیابی یکبارمصرف',
      ipAddress: extractClientIp(req),
    });
    res.json({ message: 'رمز عبور با موفقیت تغییر یافت. اکنون می‌توانید وارد شوید.' });
  });

  // ==========================================
  // AUTHENTICATED USER PROFILE & CASES
  // ==========================================

  router.get('/auth/me', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const user = db
      .prepare(
        `SELECT u.id, u.username, u.full_name as fullName, u.email, u.mobile, u.specialist_domain as specialistDomain,
                r.name as role, r.label_fa as roleLabel,
                p.age, p.education, p.city, p.occupation
         FROM users u
         JOIN roles r ON u.role_id = r.id
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE u.id = ?`
      )
      .get(req.auth!.sub);
    res.json({ user });
  });

  router.put('/users/profile', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const { fullName, age, education, city, occupation } = req.body as {
      fullName?: string;
      age?: number;
      education?: string;
      city?: string;
      occupation?: string;
    };
    if (fullName && fullName.trim().length >= 3) {
      db.prepare('UPDATE users SET full_name = ? WHERE id = ?').run(fullName.trim(), req.auth!.sub);
    }
    db.prepare(
      `INSERT INTO profiles (user_id, age, education, city, occupation, updated_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET
         age = excluded.age,
         education = excluded.education,
         city = excluded.city,
         occupation = excluded.occupation,
         updated_at = datetime('now')`
    ).run(req.auth!.sub, age || null, education || '', city || '', occupation || '');

    res.json({ message: 'نمایه کاربری با موفقیت به‌روزرسانی شد.' });
  });

  // Intake / Individual Case
  router.get('/cases/my', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const row = db
      .prepare('SELECT * FROM individual_cases WHERE user_id = ?')
      .get(req.auth!.sub) as Record<string, unknown> | undefined;
    if (!row) {
      res.json({ caseRecord: null });
      return;
    }
    res.json({
      caseRecord: {
        ...row,
        selectedServices: JSON.parse((row.selected_services_json as string) || '[]'),
        intakeData: decryptSensitive<Record<string, unknown>>(row.intake_data_enc as string | null, {}),
      },
    });
  });

  router.put('/cases/intake', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const { goal, selectedServices, intakeStep, intakeData, isDraft } = req.body as {
      goal?: string;
      selectedServices?: string[];
      intakeStep?: number;
      intakeData?: Record<string, unknown>;
      isDraft?: boolean;
    };

    const status = isDraft ? 'ذخیره موقت پذیرش' : 'پرونده فعال و تاییدشده';
    const encData = encryptSensitive(intakeData || {});
    const servicesJson = JSON.stringify(Array.isArray(selectedServices) ? selectedServices : []);

    const existing = db.prepare('SELECT id FROM individual_cases WHERE user_id = ?').get(req.auth!.sub);
    if (!existing) {
      db.prepare(
        `INSERT INTO individual_cases (user_id, case_code, goal, selected_services_json, intake_step, intake_data_enc, status, is_draft)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        req.auth!.sub,
        generateCaseCode('IND'),
        goal || '',
        servicesJson,
        intakeStep || 1,
        encData,
        status,
        isDraft ? 1 : 0
      );
    } else {
      db.prepare(
        `UPDATE individual_cases
         SET goal = ?, selected_services_json = ?, intake_step = ?, intake_data_enc = ?, status = ?, is_draft = ?, updated_at = datetime('now')
         WHERE user_id = ?`
      ).run(goal || '', servicesJson, intakeStep || 1, encData, status, isDraft ? 1 : 0, req.auth!.sub);
    }

    if (!isDraft) {
      logAudit(db, {
        actorId: req.auth!.sub,
        actorUsername: req.auth!.username,
        action: 'INTAKE_SUBMITTED',
        resourceType: 'individual_cases',
        resourceId: req.auth!.sub,
        details: 'تکمیل نهایی و ثبت پرونده پذیرش متقاضی',
        ipAddress: extractClientIp(req),
      });
    }

    res.json({ message: isDraft ? 'پیش‌نویس پرونده ذخیره شد.' : 'پرونده شما با موفقیت ثبت و فعال شد.', status });
  });

  // ==========================================
  // 7-DIMENSION ASSESSMENTS
  // ==========================================

  router.get('/assessments/dimensions', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const dimensions = db
      .prepare('SELECT * FROM assessment_dimensions ORDER BY sort_order ASC')
      .all() as Array<{ id: number; code: string; title_fa: string; description_fa: string; sort_order: number }>;

    const questions = db
      .prepare('SELECT * FROM assessment_questions WHERE is_active = 1')
      .all() as Array<{ id: number; dimension_id: number; question_text: string; question_type: string; options_json: string }>;

    const submissions = db
      .prepare('SELECT dimension_id, score_percent, risk_level, submitted_at FROM assessment_submissions WHERE user_id = ?')
      .all(req.auth!.sub) as Array<{ dimension_id: number; score_percent: number; risk_level: string; submitted_at: string }>;

    const subMap = new Map(submissions.map((s) => [s.dimension_id, s]));

    const enriched = dimensions.map((d) => ({
      ...d,
      questions: questions
        .filter((q) => q.dimension_id === d.id)
        .map((q) => ({ ...q, options: JSON.parse(q.options_json) })),
      submission: subMap.get(d.id) || null,
    }));

    res.json({ dimensions: enriched });
  });

  router.post('/assessments/submit', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const { dimensionId, answers } = req.body as {
      dimensionId?: number;
      answers?: Record<string, number | string>;
    };
    if (!dimensionId || !answers) {
      res.status(400).json({ error: 'شناسه حوزه و پاسخ‌ها الزامی است.' });
      return;
    }

    const questions = db
      .prepare('SELECT id, options_json, weight FROM assessment_questions WHERE dimension_id = ? AND is_active = 1')
      .all(dimensionId) as Array<{ id: number; options_json: string; weight: number }>;

    if (questions.length === 0) {
      res.status(404).json({ error: 'سوالی برای این حوزه یافت نشد.' });
      return;
    }

    let totalWeight = 0;
    let weightedSum = 0;
    for (const q of questions) {
      const val = Number(answers[String(q.id)] ?? 50);
      const clamped = Math.max(0, Math.min(100, Number.isFinite(val) ? val : 50));
      weightedSum += clamped * q.weight;
      totalWeight += q.weight;
    }

    const scorePercent = Math.round(weightedSum / Math.max(1, totalWeight));
    const riskLevel = computeRiskLevel(scorePercent);
    const encAnswers = encryptSensitive(answers);

    db.prepare(
      `INSERT INTO assessment_submissions (user_id, dimension_id, answers_enc, score_percent, risk_level, submitted_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id, dimension_id) DO UPDATE SET
         answers_enc = excluded.answers_enc,
         score_percent = excluded.score_percent,
         risk_level = excluded.risk_level,
         submitted_at = datetime('now')`
    ).run(req.auth!.sub, dimensionId, encAnswers, scorePercent, riskLevel);

    res.json({
      scorePercent,
      riskLevel,
      disclaimer:
        'این طبقه‌بندی صرفاً یک شاخص کمکی مدیریتی و آموزشی است و به هیچ عنوان جایگزین تشخیص تخصصی روانشناختی یا پزشکی نیست.',
    });
  });

  // ==========================================
  // LMS COURSES & LESSONS
  // ==========================================

  router.get('/courses', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const courses = db.prepare('SELECT * FROM courses WHERE is_active = 1 ORDER BY is_core_12 DESC, id ASC').all() as Array<
      Record<string, unknown>
    >;
    const lessons = db.prepare('SELECT * FROM lessons ORDER BY lesson_number ASC').all() as Array<Record<string, unknown>>;
    const enrollments = db
      .prepare('SELECT * FROM enrollments WHERE user_id = ?')
      .all(req.auth!.sub) as Array<Record<string, unknown>>;

    const enrollMap = new Map(enrollments.map((e) => [e.course_id, e]));

    const result = courses.map((c) => {
      const en = enrollMap.get(c.id);
      return {
        ...c,
        lessons: lessons
          .filter((l) => l.course_id === c.id)
          .map((l) => ({ ...l, quiz: JSON.parse((l.quiz_json as string) || '[]') })),
        enrollment: en
          ? {
              ...en,
              completedLessons: JSON.parse((en.completed_lessons_json as string) || '[]'),
              quizScores: JSON.parse((en.quiz_scores_json as string) || '{}'),
            }
          : null,
      };
    });

    res.json({ courses: result });
  });

  router.post('/courses/:id/enroll', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const courseId = Number(req.params.id);
    const course = db.prepare('SELECT id, title FROM courses WHERE id = ?').get(courseId) as
      | { id: number; title: string }
      | undefined;
    if (!course) {
      res.status(404).json({ error: 'دوره یافت نشد.' });
      return;
    }

    db.prepare(
      `INSERT OR IGNORE INTO enrollments (user_id, course_id) VALUES (?, ?)`
    ).run(req.auth!.sub, courseId);

    res.json({ message: `ثبت‌نام در «${course.title}» انجام شد.` });
  });

  router.post('/courses/:id/lessons/:lessonId/complete', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const courseId = Number(req.params.id);
    const lessonId = Number(req.params.lessonId);
    const { selectedAnswerIndex } = req.body as { selectedAnswerIndex?: number };

    const enrollment = db
      .prepare('SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?')
      .get(req.auth!.sub, courseId) as
      | {
          id: number;
          completed_lessons_json: string;
          quiz_scores_json: string;
          certificate_code: string | null;
        }
      | undefined;

    if (!enrollment) {
      res.status(400).json({ error: 'ابتدا در دوره ثبت‌نام کنید.' });
      return;
    }

    const lesson = db.prepare('SELECT id, quiz_json FROM lessons WHERE id = ? AND course_id = ?').get(lessonId, courseId) as
      | { id: number; quiz_json: string }
      | undefined;

    if (!lesson) {
      res.status(404).json({ error: 'جلسه یافت نشد.' });
      return;
    }

    const quiz = JSON.parse(lesson.quiz_json || '[]') as Array<{ correctIndex: number }>;
    let quizScore = 100;
    if (quiz.length > 0 && typeof selectedAnswerIndex === 'number') {
      quizScore = quiz[0].correctIndex === selectedAnswerIndex ? 100 : 50;
    }

    const completed = new Set<number>(JSON.parse(enrollment.completed_lessons_json || '[]'));
    completed.add(lessonId);
    const scores = JSON.parse(enrollment.quiz_scores_json || '{}') as Record<string, number>;
    scores[String(lessonId)] = quizScore;

    const totalLessons = (
      db.prepare('SELECT COUNT(*) as c FROM lessons WHERE course_id = ?').get(courseId) as { c: number }
    ).c;
    const progressPercent = Math.min(100, Math.round((completed.size / Math.max(1, totalLessons)) * 100));
    const certCode =
      progressPercent === 100
        ? enrollment.certificate_code || `CERT-${courseId}-${req.auth!.sub}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
        : null;

    db.prepare(
      `UPDATE enrollments
       SET completed_lessons_json = ?, quiz_scores_json = ?, progress_percent = ?, certificate_code = ?,
           completed_at = CASE WHEN ? = 100 THEN datetime('now') ELSE completed_at END
       WHERE id = ?`
    ).run(
      JSON.stringify(Array.from(completed)),
      JSON.stringify(scores),
      progressPercent,
      certCode,
      progressPercent,
      enrollment.id
    );

    res.json({
      progressPercent,
      quizScore,
      certificateCode: certCode,
      message: quizScore === 100 ? 'آزمون با نمره کامل پاس شد و پیشرفت ثبت گردید.' : 'جلسه ثبت شد (می‌توانید مجدداً پاسخ صحیح را تمرین کنید).',
    });
  });

  // ==========================================
  // COUPLE RECOGNITION & LIFE PLAN
  // ==========================================

  router.get('/couple', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const couple = db
      .prepare(
        `SELECT cc.*, ua.full_name as partner_a_name, ub.full_name as partner_b_name
         FROM couple_cases cc
         JOIN users ua ON cc.partner_a_id = ua.id
         LEFT JOIN users ub ON cc.partner_b_id = ub.id
         WHERE cc.partner_a_id = ? OR cc.partner_b_id = ?`
      )
      .get(req.auth!.sub, req.auth!.sub) as Record<string, unknown> | undefined;

    if (!couple) {
      res.json({ coupleCase: null, sessions: [] });
      return;
    }

    const sessions = db
      .prepare('SELECT * FROM couple_sessions WHERE couple_case_id = ? ORDER BY id DESC')
      .all(couple.id);

    res.json({ coupleCase: couple, sessions });
  });

  router.post('/couple/create', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const existing = db
      .prepare('SELECT id FROM couple_cases WHERE partner_a_id = ? OR partner_b_id = ?')
      .get(req.auth!.sub, req.auth!.sub);
    if (existing) {
      res.status(409).json({ error: 'شما هم‌اکنون دارای پرونده مشترک زوج هستید.' });
      return;
    }

    const { proposedMarriageDate, consentShared } = req.body as {
      proposedMarriageDate?: string;
      consentShared?: boolean;
    };
    if (!consentShared) {
      res.status(400).json({ error: 'تایید رضایت‌نامه اشتراک‌گذاری توافقات مشترک الزامی است.' });
      return;
    }

    const inviteCode = `CPL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const caseCode = generateCaseCode('COUPLE');

    const coupleId = db.transaction(() => {
      const info = db
        .prepare(
          `INSERT INTO couple_cases (case_code, partner_a_id, invite_code, proposed_marriage_date)
           VALUES (?, ?, ?, ?)`
        )
        .run(caseCode, req.auth!.sub, inviteCode, proposedMarriageDate || '');
      const cid = Number(info.lastInsertRowid);

      const defaultTopics = [
        ['housing', 'مسکن و محل سکونت'],
        ['finance', 'مدیریت مالی و بودجه'],
        ['career', 'اشتغال و ادامه تحصیل'],
        ['children', 'فرزندآوری و زمان‌بندی'],
        ['families', 'تعامل و مرز با خانواده‌ها'],
        ['lifestyle', 'سبک زندگی، سفر و معاشرت'],
      ];
      const insPlan = db.prepare(
        'INSERT INTO life_plans (couple_case_id, topic_key, topic_label) VALUES (?, ?, ?)'
      );
      defaultTopics.forEach(([k, l]) => insPlan.run(cid, k, l));
      return cid;
    })();

    res.status(201).json({ coupleId, inviteCode, caseCode, message: 'پرونده زوج ایجاد شد. کد دعوت را برای طرف مقابل ارسال کنید.' });
  });

  router.post('/couple/join', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const { inviteCode, consentShared } = req.body as { inviteCode?: string; consentShared?: boolean };
    if (!inviteCode || !consentShared) {
      res.status(400).json({ error: 'کد دعوت و تایید رضایت مشترک الزامی است.' });
      return;
    }

    const couple = db
      .prepare('SELECT * FROM couple_cases WHERE invite_code = ?')
      .get(inviteCode.trim().toUpperCase()) as { id: number; partner_a_id: number; partner_b_id: number | null } | undefined;

    if (!couple) {
      res.status(404).json({ error: 'کد دعوت معتبر یافت نشد.' });
      return;
    }
    if (couple.partner_a_id === req.auth!.sub) {
      res.status(400).json({ error: 'نمی‌توانید به پرونده خودتان بپیوندید.' });
      return;
    }
    if (couple.partner_b_id) {
      res.status(409).json({ error: 'این پرونده مشترک قبلاً تکمیل شده است.' });
      return;
    }

    db.prepare(
      `UPDATE couple_cases SET partner_b_id = ?, status = 'فعال — در حال شناخت و برنامه‌ریزی' WHERE id = ?`
    ).run(req.auth!.sub, couple.id);

    res.json({ message: 'اتصال پرونده زوج با موفقیت انجام شد.' });
  });

  router.post('/couple/sessions', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const couple = db
      .prepare('SELECT id FROM couple_cases WHERE partner_a_id = ? OR partner_b_id = ?')
      .get(req.auth!.sub, req.auth!.sub) as { id: number } | undefined;
    if (!couple) {
      res.status(400).json({ error: 'ابتدا پرونده مشترک زوج را ایجاد کنید یا به آن بپیوندید.' });
      return;
    }
    const { title, topics, agreements, actionItems } = req.body as {
      title?: string;
      topics?: string;
      agreements?: string;
      actionItems?: string;
    };
    if (!title || !topics) {
      res.status(400).json({ error: 'عنوان و محورهای گفتگو الزامی است.' });
      return;
    }

    db.prepare(
      `INSERT INTO couple_sessions (couple_case_id, title, topics, agreements, action_items, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(couple.id, title.trim(), topics.trim(), agreements || '', actionItems || '', req.auth!.sub);

    res.status(201).json({ message: 'جلسه شناخت زوج با موفقیت ثبت شد.' });
  });

  // Life Plan
  router.get('/life-plan', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const couple = db
      .prepare('SELECT id, case_code, partner_a_id, partner_b_id FROM couple_cases WHERE partner_a_id = ? OR partner_b_id = ?')
      .get(req.auth!.sub, req.auth!.sub) as
      | { id: number; case_code: string; partner_a_id: number; partner_b_id: number | null }
      | undefined;

    if (!couple) {
      res.json({ coupleCase: null, items: [] });
      return;
    }
    const items = db.prepare('SELECT * FROM life_plans WHERE couple_case_id = ? ORDER BY id ASC').all(couple.id);
    res.json({
      coupleCase: couple,
      roleSide: couple.partner_a_id === req.auth!.sub ? 'a' : 'b',
      items,
      legalNotice: 'این سند صرفاً یک نقشه راه آموزشی و توافق داخلی زوجین است و جایگزین اسناد رسمی حقوقی نیست.',
    });
  });

  router.put('/life-plan/:topicKey', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const couple = db
      .prepare('SELECT id, partner_a_id FROM couple_cases WHERE partner_a_id = ? OR partner_b_id = ?')
      .get(req.auth!.sub, req.auth!.sub) as { id: number; partner_a_id: number } | undefined;
    if (!couple) {
      res.status(400).json({ error: 'پرونده مشترک زوج یافت نشد.' });
      return;
    }
    const side = couple.partner_a_id === req.auth!.sub ? 'a' : 'b';
    const { viewText, agreementPercent, disagreementNote, finalDecision } = req.body as {
      viewText?: string;
      agreementPercent?: number;
      disagreementNote?: string;
      finalDecision?: string;
    };

    const col = side === 'a' ? 'partner_a_view' : 'partner_b_view';
    db.prepare(
      `UPDATE life_plans
       SET ${col} = COALESCE(?, ${col}),
           agreement_percent = COALESCE(?, agreement_percent),
           disagreement_note = COALESCE(?, disagreement_note),
           final_decision = COALESCE(?, final_decision),
           updated_at = datetime('now')
       WHERE couple_case_id = ? AND topic_key = ?`
    ).run(
      viewText ?? null,
      typeof agreementPercent === 'number' ? Math.max(0, Math.min(100, agreementPercent)) : null,
      disagreementNote ?? null,
      finalDecision ?? null,
      couple.id,
      req.params.topicKey
    );

    res.json({ message: 'بخش نقشه زندگی مشترک به‌روزرسانی شد.' });
  });

  // ==========================================
  // FAMILY PROFILES & 6-PART FAMILY TRAINING
  // ==========================================

  router.get('/family', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const profiles = db.prepare('SELECT * FROM family_profiles WHERE user_id = ? ORDER BY id DESC').all(req.auth!.sub) as Array<
      Record<string, unknown>
    >;
    res.json({
      familyProfiles: profiles.map((p) => ({
        ...p,
        completedModules: JSON.parse((p.completed_modules_json as string) || '[]'),
      })),
    });
  });

  router.post('/family', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const { relationSide, parentNames, contactPhone, emotionalSupportScore, financialSupportScore, notes, consentGiven } =
      req.body as {
        relationSide?: string;
        parentNames?: string;
        contactPhone?: string;
        emotionalSupportScore?: number;
        financialSupportScore?: number;
        notes?: string;
        consentGiven?: boolean;
      };

    if (!relationSide || !parentNames || !contactPhone || !consentGiven) {
      res.status(400).json({ error: 'مشخصات خانواده، شماره تماس و رضایت ثبت اطلاعات الزامی است.' });
      return;
    }

    db.prepare(
      `INSERT INTO family_profiles (user_id, relation_side, parent_names, contact_phone, emotional_support_score, financial_support_score, consent_given, notes)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(
      req.auth!.sub,
      relationSide,
      parentNames.trim(),
      contactPhone.trim(),
      Number(emotionalSupportScore) || 70,
      Number(financialSupportScore) || 50,
      notes || ''
    );

    res.status(201).json({ message: 'پروفایل خانواده با رضایت ثبت شد.' });
  });

  router.post('/family/:id/complete-module', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const { moduleIndex } = req.body as { moduleIndex?: number };
    const row = db
      .prepare('SELECT id, completed_modules_json FROM family_profiles WHERE id = ? AND user_id = ?')
      .get(Number(req.params.id), req.auth!.sub) as { id: number; completed_modules_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'پروفایل خانواده یافت نشد.' });
      return;
    }
    const set = new Set<number>(JSON.parse(row.completed_modules_json || '[]'));
    if (typeof moduleIndex === 'number') set.add(moduleIndex);
    db.prepare('UPDATE family_profiles SET completed_modules_json = ? WHERE id = ?').run(
      JSON.stringify(Array.from(set)),
      row.id
    );
    res.json({ completedModules: Array.from(set) });
  });

  // ==========================================
  // SPECIALISTS & APPOINTMENTS
  // ==========================================

  router.get('/specialists', authMiddleware, (_req: AuthenticatedRequest, res: Response) => {
    const rows = db.prepare('SELECT * FROM specialists WHERE is_verified = 1 ORDER BY id ASC').all() as Array<
      Record<string, unknown>
    >;
    res.json({
      specialists: rows.map((s) => ({
        ...s,
        availableSlots: JSON.parse((s.available_slots_json as string) || '[]'),
      })),
    });
  });

  router.get('/appointments', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const rows = db
      .prepare(
        `SELECT a.*, s.full_name as specialist_name, s.specialty, s.domain_code
         FROM appointments a
         JOIN specialists s ON a.specialist_id = s.id
         WHERE a.user_id = ?
         ORDER BY a.id DESC`
      )
      .all(req.auth!.sub) as Array<Record<string, unknown>>;

    res.json({
      appointments: rows.map((r) => ({
        ...r,
        sessionReport: r.session_report_enc ? decryptSensitive<string>(r.session_report_enc as string, '') : null,
      })),
    });
  });

  router.post('/appointments', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const { specialistId, slotLabel, scheduledDateJalali, topic } = req.body as {
      specialistId?: number;
      slotLabel?: string;
      scheduledDateJalali?: string;
      topic?: string;
    };
    if (!specialistId || !slotLabel || !topic) {
      res.status(400).json({ error: 'انتخاب متخصص، زمان نوبت و موضوع جلسه الزامی است.' });
      return;
    }

    const spec = db.prepare('SELECT id, full_name, fee_toman FROM specialists WHERE id = ? AND is_verified = 1').get(specialistId) as
      | { id: number; full_name: string; fee_toman: number }
      | undefined;
    if (!spec) {
      res.status(404).json({ error: 'متخصص معتبر یافت نشد.' });
      return;
    }

    const invNo = `INV-${Date.now().toString().slice(-6)}-${req.auth!.sub}`;
    db.transaction(() => {
      db.prepare(
        `INSERT INTO appointments (user_id, specialist_id, slot_label, scheduled_date_jalali, topic, fee_toman)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(req.auth!.sub, spec.id, slotLabel, scheduledDateJalali || '۱۴۰۵/۰۹/۱۰', topic.trim(), spec.fee_toman);

      db.prepare(
        `INSERT INTO payments (user_id, invoice_number, title, amount_toman, payment_type, status)
         VALUES (?, ?, ?, ?, 'حق‌الزحمه جلسه مشاوره', 'در انتظار پرداخت')`
      ).run(req.auth!.sub, invNo, `جلسه مشاوره با ${spec.full_name}`, spec.fee_toman);

      db.prepare('INSERT INTO notifications (user_id, title, body, category) VALUES (?, ?, ?, ?)').run(
        req.auth!.sub,
        'رزرو نوبت مشاوره ثبت شد',
        `نوبت شما با ${spec.full_name} در بازه ${slotLabel} ثبت گردید.`,
        'نوبت‌دهی'
      );
    })();

    res.status(201).json({ message: 'نوبت مشاوره رزرو و فاکتور آن در بخش مالی صادر شد.' });
  });

  // ==========================================
  // ECONOMIC SUPPORT & PAYMENTS
  // ==========================================

  router.get('/support/my', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const requests = db
      .prepare(
        `SELECT sr.*, sp.name as sponsor_name
         FROM support_requests sr
         LEFT JOIN sponsors sp ON sr.allocated_sponsor_id = sp.id
         WHERE sr.user_id = ?
         ORDER BY sr.id DESC`
      )
      .all(req.auth!.sub) as Array<Record<string, unknown>>;

    const sponsors = db.prepare('SELECT id, name, sponsor_type, support_categories_json, conditions_text FROM sponsors').all() as Array<
      Record<string, unknown>
    >;

    res.json({
      requests: requests.map((r) => ({
        ...r,
        reason: decryptSensitive<string>(r.reason_enc as string, ''),
      })),
      sponsors: sponsors.map((s) => ({
        ...s,
        categories: JSON.parse((s.support_categories_json as string) || '[]'),
      })),
    });
  });

  router.post('/support/request', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const { supportType, requestedAmountToman, reason, priority } = req.body as {
      supportType?: string;
      requestedAmountToman?: number;
      reason?: string;
      priority?: string;
    };
    if (!supportType || !requestedAmountToman || requestedAmountToman <= 0 || !reason) {
      res.status(400).json({ error: 'نوع حمایت، مبلغ درخواستی و شرح وضعیت الزامی است.' });
      return;
    }

    const encReason = encryptSensitive(reason.trim());
    db.prepare(
      `INSERT INTO support_requests (user_id, support_type, requested_amount_toman, reason_enc, priority)
       VALUES (?, ?, ?, ?, ?)`
    ).run(req.auth!.sub, supportType, Math.round(requestedAmountToman), encReason, priority || 'متوسط');

    res.status(201).json({ message: 'درخواست حمایت اقتصادی ثبت شد و جهت ارزیابی مددکاری ارجاع گردید.' });
  });

  router.get('/payments/my', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const payments = db.prepare('SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC').all(req.auth!.sub);
    res.json({ payments });
  });

  router.post('/payments/:id/pay', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const payId = Number(req.params.id);
    const payment = db
      .prepare('SELECT * FROM payments WHERE id = ? AND user_id = ?')
      .get(payId, req.auth!.sub) as { id: number; status: string; amount_toman: number; title: string } | undefined;

    if (!payment) {
      res.status(404).json({ error: 'فاکتور یافت نشد.' });
      return;
    }
    if (payment.status === 'پرداخت شده') {
      res.status(400).json({ error: 'این فاکتور قبلاً پرداخت شده است.' });
      return;
    }

    const ref = `PG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    db.prepare(
      `UPDATE payments SET status = 'پرداخت شده', gateway_ref = ?, paid_at = datetime('now') WHERE id = ?`
    ).run(ref, payment.id);

    logAudit(db, {
      actorId: req.auth!.sub,
      actorUsername: req.auth!.username,
      action: 'PAYMENT_COMPLETED',
      resourceType: 'payments',
      resourceId: payment.id,
      details: `پرداخت آزمایشی فاکتور «${payment.title}» به مبلغ ${payment.amount_toman} تومان (کد پیگیری ${ref})`,
      ipAddress: extractClientIp(req),
    });

    res.json({ message: 'پرداخت با موفقیت ثبت شد.', gatewayRef: ref });
  });

  // ==========================================
  // 5-YEAR FOLLOW-UP & CRISIS MANAGEMENT
  // ==========================================

  router.get('/followups', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const rows = db.prepare('SELECT * FROM follow_ups WHERE user_id = ? ORDER BY id DESC').all(req.auth!.sub) as Array<
      Record<string, unknown>
    >;
    res.json({
      followups: rows.map((r) => ({
        ...r,
        challenges: decryptSensitive<string>(r.challenges_enc as string, ''),
      })),
    });
  });

  router.post('/followups', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const { milestoneLabel, satisfactionScore, challenges, needsHelp } = req.body as {
      milestoneLabel?: string;
      satisfactionScore?: number;
      challenges?: string;
      needsHelp?: boolean;
    };
    if (!milestoneLabel || typeof satisfactionScore !== 'number') {
      res.status(400).json({ error: 'دوره پیگیری و امتیاز رضایت الزامی است.' });
      return;
    }

    const score = Math.max(1, Math.min(10, satisfactionScore));
    const encChallenges = encryptSensitive(challenges || '');

    db.prepare(
      `INSERT INTO follow_ups (user_id, milestone_label, satisfaction_score, challenges_enc, needs_help)
       VALUES (?, ?, ?, ?, ?)`
    ).run(req.auth!.sub, milestoneLabel, score, encChallenges, needsHelp ? 1 : 0);

    if (needsHelp || score <= 4) {
      db.prepare('INSERT INTO notifications (user_id, title, body, category) VALUES (?, ?, ?, ?)').run(
        req.auth!.sub,
        'یادآوری حمایت تخصصی پیگیری پنج‌ساله',
        'بر اساس گزارش دوره اخیر، پیشنهاد می‌شود یک جلسه مرور و پشتیبانی با مشاور خانواده رزرو نمایید.',
        'پیگیری'
      );
    }

    res.status(201).json({ message: 'گزارش پیگیری دوره‌ای با موفقیت ثبت شد.' });
  });

  router.get('/crisis', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const alerts = db.prepare('SELECT * FROM crisis_alerts WHERE user_id = ? ORDER BY id DESC').all(req.auth!.sub) as Array<
      Record<string, unknown>
    >;
    res.json({
      alerts: alerts.map((a) => ({
        ...a,
        description: decryptSensitive<string>(a.description_enc as string, ''),
      })),
    });
  });

  router.post('/crisis', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const { severity, category, description, privateSafetyMode } = req.body as {
      severity?: string;
      category?: string;
      description?: string;
      privateSafetyMode?: boolean;
    };

    const allowedSeverities = ['سبز', 'زرد', 'نارنجی', 'قرمز'];
    const sev = severity && allowedSeverities.includes(severity) ? severity : 'نارنجی';
    if (!category || !description) {
      res.status(400).json({ error: 'دسته‌بندی و شرح وضعیت بحران الزامی است.' });
      return;
    }

    const autoTarget = getAutoReferralTarget(category, sev);
    const safetyActive = privateSafetyMode || category.includes('خشونت') || sev === 'قرمز' ? 1 : 0;

    const info = db
      .prepare(
        `INSERT INTO crisis_alerts (user_id, severity, category, description_enc, auto_referral_target, safety_protocol_active)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(req.auth!.sub, sev, category, encryptSensitive(description.trim()), autoTarget, safetyActive);

    logAudit(db, {
      actorId: req.auth!.sub,
      actorUsername: req.auth!.username,
      action: 'CRISIS_ALERT_REPORTED',
      resourceType: 'crisis_alerts',
      resourceId: Number(info.lastInsertRowid),
      details: `ثبت هشدار بحران سطح ${sev} در دسته «${category}» — ارجاع خودکار: ${autoTarget}`,
      ipAddress: extractClientIp(req),
      severity: sev === 'قرمز' ? 'critical' : 'warning',
    });

    res.status(201).json({
      severity: sev,
      autoReferralTarget: autoTarget,
      safetyProtocolActive: Boolean(safetyActive),
      message: 'گزارش بحران به صورت کاملاً محرمانه ثبت شد و پروتکل ارجاع فوری فعال گردید.',
    });
  });

  // Notifications & Complaints
  router.get('/notifications', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const rows = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC').all(req.auth!.sub);
    res.json({ notifications: rows });
  });

  router.patch('/notifications/:id/read', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
      Number(req.params.id),
      req.auth!.sub
    );
    res.json({ ok: true });
  });

  router.get('/complaints', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const rows = db.prepare('SELECT * FROM complaints WHERE user_id = ? ORDER BY id DESC').all(req.auth!.sub);
    res.json({ complaints: rows });
  });

  router.post('/complaints', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const { targetType, subject, details } = req.body as {
      targetType?: string;
      subject?: string;
      details?: string;
    };
    if (!targetType || !subject || !details) {
      res.status(400).json({ error: 'موضوع، بخش مرتبط و شرح شکایت یا بازخورد الزامی است.' });
      return;
    }
    db.prepare('INSERT INTO complaints (user_id, target_type, subject, details) VALUES (?, ?, ?, ?)').run(
      req.auth!.sub,
      targetType,
      subject.trim(),
      details.trim()
    );
    res.status(201).json({ message: 'شکایت یا بازخورد شما ثبت شد و توسط تیم نظارت بررسی می‌شود.' });
  });

  // ==========================================
  // SPECIALIST & INTAKE OFFICER WORKSPACE
  // ==========================================

  router.get(
    '/specialist/workspace',
    authMiddleware,
    requireRoles('specialist', 'intake_officer', 'org_manager', 'super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const specialist = db
        .prepare('SELECT * FROM specialists WHERE user_id = ?')
        .get(req.auth!.sub) as { id: number; domain_code: string; full_name: string } | undefined;

      const appointments = specialist
        ? (db
            .prepare(
              `SELECT a.*, u.full_name as client_name, u.mobile as client_mobile
               FROM appointments a
               JOIN users u ON a.user_id = u.id
               WHERE a.specialist_id = ?
               ORDER BY a.id DESC`
            )
            .all(specialist.id) as Array<Record<string, unknown>>)
        : (db
            .prepare(
              `SELECT a.*, u.full_name as client_name, s.full_name as specialist_name
               FROM appointments a
               JOIN users u ON a.user_id = u.id
               JOIN specialists s ON a.specialist_id = s.id
               ORDER BY a.id DESC LIMIT 40`
            )
            .all() as Array<Record<string, unknown>>);

      const totalEarned = appointments
        .filter((a) => a.status === 'برگزار شده')
        .reduce((acc, a) => acc + Number(a.fee_toman || 0), 0);

      res.json({
        specialist,
        appointments: appointments.map((a) => ({
          ...a,
          sessionReport: a.session_report_enc ? decryptSensitive<string>(a.session_report_enc as string, '') : '',
        })),
        totalEarnedToman: totalEarned,
      });
    }
  );

  router.post(
    '/specialist/appointments/:id/report',
    authMiddleware,
    requireRoles('specialist', 'super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const apptId = Number(req.params.id);
      const { reportText, status } = req.body as { reportText?: string; status?: string };
      if (!reportText) {
        res.status(400).json({ error: 'متن گزارش جلسه الزامی است.' });
        return;
      }

      const encReport = encryptSensitive(reportText.trim());
      db.prepare('UPDATE appointments SET session_report_enc = ?, status = ? WHERE id = ?').run(
        encReport,
        status || 'برگزار شده',
        apptId
      );

      logAudit(db, {
        actorId: req.auth!.sub,
        actorUsername: req.auth!.username,
        action: 'SESSION_REPORT_SUBMITTED',
        resourceType: 'appointments',
        resourceId: apptId,
        details: 'ثبت گزارش محرمانه جلسه تخصصی و محاسبه حق‌الزحمه',
        ipAddress: extractClientIp(req),
      });

      res.json({ message: 'گزارش جلسه به صورت رمزنگاری‌شده ثبت شد.' });
    }
  );

  // ==========================================
  // ADMIN PANEL ROUTES (STRICT RBAC)
  // ==========================================

  const adminRoles = requireRoles('super_admin', 'org_manager', 'intake_officer');

  router.get('/admin/overview', authMiddleware, adminRoles, (_req: AuthenticatedRequest, res: Response) => {
    const usersCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
    const casesCount = (db.prepare('SELECT COUNT(*) as c FROM individual_cases').get() as { c: number }).c;
    const couplesCount = (db.prepare('SELECT COUNT(*) as c FROM couple_cases').get() as { c: number }).c;
    const appointmentsCount = (db.prepare('SELECT COUNT(*) as c FROM appointments').get() as { c: number }).c;
    const openCrisisCount = (db.prepare("SELECT COUNT(*) as c FROM crisis_alerts WHERE status = 'باز'").get() as { c: number }).c;
    const pendingSupportCount = (
      db.prepare("SELECT COUNT(*) as c FROM support_requests WHERE status = 'در حال بررسی'").get() as { c: number }
    ).c;

    const operationalRevenue = (
      db.prepare("SELECT COALESCE(SUM(amount_toman), 0) as s FROM payments WHERE status = 'پرداخت شده'").get() as { s: number }
    ).s;
    const supportAllocated = (
      db.prepare('SELECT COALESCE(SUM(allocated_toman), 0) as s FROM sponsors').get() as { s: number }
    ).s;

    res.json({
      kpis: {
        usersCount,
        casesCount,
        couplesCount,
        appointmentsCount,
        openCrisisCount,
        pendingSupportCount,
        operationalRevenueToman: operationalRevenue,
        supportFundAllocatedToman: supportAllocated,
      },
    });
  });

  router.get('/admin/users', authMiddleware, adminRoles, (_req: AuthenticatedRequest, res: Response) => {
    const users = db
      .prepare(
        `SELECT u.id, u.username, u.full_name, u.email, u.mobile, u.specialist_domain, u.mfa_enabled, u.is_active, u.created_at,
                r.id as role_id, r.name as role_name, r.label_fa as role_label
         FROM users u JOIN roles r ON u.role_id = r.id
         ORDER BY u.id DESC`
      )
      .all();
    const roles = db.prepare('SELECT * FROM roles ORDER BY id ASC').all();
    res.json({ users, roles });
  });

  router.post(
    '/admin/users',
    authMiddleware,
    requireRoles('super_admin', 'org_manager'),
    async (req: AuthenticatedRequest, res: Response) => {
      const { fullName, email, mobile, password, roleName, specialistDomain, specialty, licenseNumber, feeToman } =
        req.body as {
          fullName?: string;
          email?: string;
          mobile?: string;
          password?: string;
          roleName?: string;
          specialistDomain?: string;
          specialty?: string;
          licenseNumber?: string;
          feeToman?: number;
        };

      if (!fullName || !email || !mobile || !password || !roleName || !isStrongPassword(password)) {
        res.status(400).json({ error: 'تمامی فیلدهای کاربر و رمز عبور معتبر (حداقل ۸ کاراکتر شامل حرف و عدد) الزامی است.' });
        return;
      }

      if (roleName === 'super_admin' && req.auth!.role !== 'super_admin') {
        res.status(403).json({ error: 'فقط مدیر اصلی مجاز به ایجاد نقش هم‌سطح است.' });
        return;
      }

      const role = db.prepare('SELECT id FROM roles WHERE name = ?').get(roleName) as { id: number } | undefined;
      if (!role) {
        res.status(400).json({ error: 'نقش انتخاب‌شده معتبر نیست.' });
        return;
      }

      const pwHash = await hashPassword(password);
      try {
        const uid = db.transaction(() => {
          const info = db
            .prepare(
              `INSERT INTO users (username, full_name, email, mobile, password_hash, role_id, specialist_domain, email_verified, mobile_verified)
               VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)`
            )
            .run(mobile.trim(), fullName.trim(), email.trim().toLowerCase(), mobile.trim(), pwHash, role.id, specialistDomain || null);
          const id = Number(info.lastInsertRowid);

          if (roleName === 'specialist') {
            db.prepare(
              `INSERT INTO specialists (user_id, full_name, specialty, domain_code, license_number, bio, avatar_url, fee_toman, available_slots_json, is_verified)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
            ).run(
              id,
              fullName.trim(),
              specialty || 'مشاور خانواده',
              specialistDomain || 'psychology',
              licenseNumber || 'ثبت‌شده در سامانه',
              'متخصص تاییدشده سامانه همراه ازدواج پایدار',
              '/src/assets/images/specialist_portrait_1_1795726654357.jpg',
              Number(feeToman) || 550000,
              JSON.stringify(['شنبه ۱۰:۰۰ تا ۱۱:۰۰', 'سه‌شنبه ۱۶:۰۰ تا ۱۷:۰۰'])
            );
          }
          return id;
        })();

        logAudit(db, {
          actorId: req.auth!.sub,
          actorUsername: req.auth!.username,
          action: 'ADMIN_USER_CREATED',
          resourceType: 'users',
          resourceId: uid,
          details: `ایجاد کاربر جدید با نقش ${roleName}`,
          ipAddress: extractClientIp(req),
        });
        res.status(201).json({ id: uid, message: 'حساب جدید با موفقیت ایجاد شد.' });
      } catch {
        res.status(409).json({ error: 'ایمیل یا شماره موبایل تکراری است.' });
      }
    }
  );

  router.patch(
    '/admin/users/:id/role',
    authMiddleware,
    requireRoles('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const targetId = Number(req.params.id);
      const { roleId, isActive } = req.body as { roleId?: number; isActive?: boolean };
      if (typeof roleId === 'number') {
        db.prepare('UPDATE users SET role_id = ? WHERE id = ?').run(roleId, targetId);
      }
      if (typeof isActive === 'boolean') {
        db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, targetId);
      }
      logAudit(db, {
        actorId: req.auth!.sub,
        actorUsername: req.auth!.username,
        action: 'ADMIN_USER_UPDATED',
        resourceType: 'users',
        resourceId: targetId,
        details: `تغییر وضعیت یا نقش کاربر ${targetId}`,
        ipAddress: extractClientIp(req),
        severity: 'warning',
      });
      res.json({ message: 'تغییرات کاربر ثبت شد.' });
    }
  );

  router.delete(
    '/admin/users/:id',
    authMiddleware,
    requireRoles('super_admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const targetId = Number(req.params.id);
      const { confirmPassword } = req.body as { confirmPassword?: string };
      if (targetId === req.auth!.sub) {
        res.status(400).json({ error: 'حساب مدیر اصلی قابل حذف نیست.' });
        return;
      }
      const admin = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.auth!.sub) as {
        password_hash: string | null;
      };
      if (!confirmPassword || !admin.password_hash || !(await verifyPassword(confirmPassword, admin.password_hash))) {
        res.status(403).json({ error: 'برای عملیات غیرقابل بازگشت حذف، تایید مجدد رمز عبور مدیر الزامی است.' });
        return;
      }
      db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
      logAudit(db, {
        actorId: req.auth!.sub,
        actorUsername: req.auth!.username,
        action: 'ADMIN_USER_DELETED',
        resourceType: 'users',
        resourceId: targetId,
        details: `حذف دائم کاربر ${targetId} پس از تایید مجدد رمز مدیر`,
        ipAddress: extractClientIp(req),
        severity: 'critical',
      });
      res.json({ message: 'حساب کاربری با تایید مجدد حذف شد.' });
    }
  );

  router.get('/admin/cases', authMiddleware, adminRoles, (_req: AuthenticatedRequest, res: Response) => {
    const individualCases = db
      .prepare(
        `SELECT ic.*, u.full_name, u.mobile
         FROM individual_cases ic JOIN users u ON ic.user_id = u.id
         ORDER BY ic.id DESC`
      )
      .all() as Array<Record<string, unknown>>;
    const coupleCases = db
      .prepare(
        `SELECT cc.*, ua.full_name as partner_a_name, ub.full_name as partner_b_name
         FROM couple_cases cc
         JOIN users ua ON cc.partner_a_id = ua.id
         LEFT JOIN users ub ON cc.partner_b_id = ub.id
         ORDER BY cc.id DESC`
      )
      .all();
    res.json({
      individualCases: individualCases.map((c) => ({
        ...c,
        intakeData: decryptSensitive<Record<string, unknown>>(c.intake_data_enc as string | null, {}),
      })),
      coupleCases,
    });
  });

  router.post(
    '/admin/referrals',
    authMiddleware,
    adminRoles,
    (req: AuthenticatedRequest, res: Response) => {
      const { caseId, toSpecialistId, reason, priority } = req.body as {
        caseId?: number;
        toSpecialistId?: number;
        reason?: string;
        priority?: string;
      };
      if (!caseId || !toSpecialistId || !reason) {
        res.status(400).json({ error: 'انتخاب پرونده، متخصص و دلیل ارجاع الزامی است.' });
        return;
      }
      db.prepare(
        'INSERT INTO referrals (case_id, from_user_id, to_specialist_id, reason, priority) VALUES (?, ?, ?, ?, ?)'
      ).run(caseId, req.auth!.sub, toSpecialistId, reason, priority || 'عادی');
      logAudit(db, {
        actorId: req.auth!.sub,
        actorUsername: req.auth!.username,
        action: 'CASE_REFERRED',
        resourceType: 'referrals',
        resourceId: caseId,
        details: `ارجاع پرونده ${caseId} به متخصص ${toSpecialistId}`,
        ipAddress: extractClientIp(req),
      });
      res.status(201).json({ message: 'ارجاع پرونده ثبت شد.' });
    }
  );

  // Admin: Assessment Question Editor
  router.get('/admin/assessments', authMiddleware, adminRoles, (_req: AuthenticatedRequest, res: Response) => {
    const dimensions = db.prepare('SELECT * FROM assessment_dimensions ORDER BY sort_order ASC').all();
    const questions = db.prepare('SELECT * FROM assessment_questions ORDER BY id DESC').all();
    res.json({ dimensions, questions });
  });

  router.post(
    '/admin/assessments/questions',
    authMiddleware,
    requireRoles('super_admin', 'org_manager'),
    (req: AuthenticatedRequest, res: Response) => {
      const { dimensionId, questionText, weight } = req.body as {
        dimensionId?: number;
        questionText?: string;
        weight?: number;
      };
      if (!dimensionId || !questionText) {
        res.status(400).json({ error: 'حوزه و متن سوال الزامی است.' });
        return;
      }
      const standardOptions = JSON.stringify([
        { label: 'کاملاً آماده و شفاف (تسلط و توافق بالا)', score: 100 },
        { label: 'تا حد زیادی آماده (نیاز به گفتگوی تکمیلی)', score: 75 },
        { label: 'متوسط (نیازمند آموزش یا تمرین بیشتر)', score: 50 },
        { label: 'کم یا نامشخص (نیازمند بررسی تخصصی)', score: 25 },
      ]);
      const info = db
        .prepare(
          'INSERT INTO assessment_questions (dimension_id, question_text, question_type, options_json, weight) VALUES (?, ?, ?, ?, ?)'
        )
        .run(dimensionId, questionText.trim(), 'choice', standardOptions, weight || 1);
      res.status(201).json({ id: Number(info.lastInsertRowid), message: 'سوال ارزیابی اضافه شد.' });
    }
  );

  // Admin: Courses
  router.post(
    '/admin/courses',
    authMiddleware,
    requireRoles('super_admin', 'org_manager'),
    (req: AuthenticatedRequest, res: Response) => {
      const { title, description, instructorName, durationHours, priceToman } = req.body as {
        title?: string;
        description?: string;
        instructorName?: string;
        durationHours?: number;
        priceToman?: number;
      };
      if (!title || !description || !instructorName) {
        res.status(400).json({ error: 'عنوان، توضیحات و نام مدرس دوره الزامی است.' });
        return;
      }
      const info = db
        .prepare(
          'INSERT INTO courses (title, description, instructor_name, duration_hours, price_toman) VALUES (?, ?, ?, ?, ?)'
        )
        .run(title.trim(), description.trim(), instructorName.trim(), durationHours || 6, priceToman || 0);
      res.status(201).json({ id: Number(info.lastInsertRowid), message: 'دوره جدید ایجاد شد.' });
    }
  );

  // Admin: Support & Financial Disclosure
  router.get('/admin/support', authMiddleware, adminRoles, (_req: AuthenticatedRequest, res: Response) => {
    const requests = db
      .prepare(
        `SELECT sr.*, u.full_name as applicant_name, u.mobile, sp.name as sponsor_name
         FROM support_requests sr
         JOIN users u ON sr.user_id = u.id
         LEFT JOIN sponsors sp ON sr.allocated_sponsor_id = sp.id
         ORDER BY sr.id DESC`
      )
      .all() as Array<Record<string, unknown>>;
    const sponsors = db.prepare('SELECT * FROM sponsors ORDER BY id ASC').all();
    const payments = db
      .prepare(
        `SELECT p.*, u.full_name as payer_name
         FROM payments p JOIN users u ON p.user_id = u.id
         ORDER BY p.id DESC`
      )
      .all();

    res.json({
      requests: requests.map((r) => ({
        ...r,
        reason: decryptSensitive<string>(r.reason_enc as string, ''),
      })),
      sponsors,
      payments,
    });
  });

  router.patch(
    '/admin/support/:id',
    authMiddleware,
    requireRoles('super_admin', 'org_manager'),
    (req: AuthenticatedRequest, res: Response) => {
      const reqId = Number(req.params.id);
      const { status, sponsorId, approvedAmountToman } = req.body as {
        status?: string;
        sponsorId?: number;
        approvedAmountToman?: number;
      };
      if (!status) {
        res.status(400).json({ error: 'وضعیت بررسی الزامی است.' });
        return;
      }

      db.transaction(() => {
        db.prepare(
          `UPDATE support_requests
           SET status = ?, allocated_sponsor_id = ?, approved_amount_toman = ?, reviewed_by = ?
           WHERE id = ?`
        ).run(status, sponsorId || null, Number(approvedAmountToman) || 0, req.auth!.sub, reqId);

        if (status === 'تایید و تخصیص‌یافته' && sponsorId && approvedAmountToman) {
          db.prepare('UPDATE sponsors SET allocated_toman = allocated_toman + ? WHERE id = ?').run(
            Number(approvedAmountToman),
            sponsorId
          );
        }
      })();

      logAudit(db, {
        actorId: req.auth!.sub,
        actorUsername: req.auth!.username,
        action: 'SUPPORT_REQUEST_REVIEWED',
        resourceType: 'support_requests',
        resourceId: reqId,
        details: `تغییر وضعیت حمایت اقتصادی به «${status}»`,
        ipAddress: extractClientIp(req),
      });
      res.json({ message: 'وضعیت درخواست حمایت به‌روزرسانی شد.' });
    }
  );

  // Admin: Crisis, FollowUps, Complaints, Audit Logs, Settings, Backup
  router.get('/admin/crisis', authMiddleware, adminRoles, (_req: AuthenticatedRequest, res: Response) => {
    const alerts = db
      .prepare(
        `SELECT ca.*, u.full_name, u.mobile
         FROM crisis_alerts ca JOIN users u ON ca.user_id = u.id
         ORDER BY ca.id DESC`
      )
      .all() as Array<Record<string, unknown>>;
    const followups = db
      .prepare(
        `SELECT f.*, u.full_name
         FROM follow_ups f JOIN users u ON f.user_id = u.id
         ORDER BY f.id DESC`
      )
      .all() as Array<Record<string, unknown>>;
    const complaints = db
      .prepare(
        `SELECT c.*, u.full_name
         FROM complaints c JOIN users u ON c.user_id = u.id
         ORDER BY c.id DESC`
      )
      .all();

    res.json({
      alerts: alerts.map((a) => ({ ...a, description: decryptSensitive<string>(a.description_enc as string, '') })),
      followups: followups.map((f) => ({ ...f, challenges: decryptSensitive<string>(f.challenges_enc as string, '') })),
      complaints,
    });
  });

  router.patch('/admin/crisis/:id', authMiddleware, adminRoles, (req: AuthenticatedRequest, res: Response) => {
    const { status } = req.body as { status?: string };
    db.prepare('UPDATE crisis_alerts SET status = ?, handled_by = ? WHERE id = ?').run(
      status || 'در حال پیگیری تخصصی',
      req.auth!.sub,
      Number(req.params.id)
    );
    logAudit(db, {
      actorId: req.auth!.sub,
      actorUsername: req.auth!.username,
      action: 'CRISIS_ALERT_HANDLED',
      resourceType: 'crisis_alerts',
      resourceId: req.params.id,
      details: `تغییر وضعیت بحران به «${status || 'در حال پیگیری تخصصی'}»`,
      ipAddress: extractClientIp(req),
      severity: 'warning',
    });
    res.json({ message: 'وضعیت هشدار بحران به‌روزرسانی شد.' });
  });

  router.patch('/admin/complaints/:id', authMiddleware, adminRoles, (req: AuthenticatedRequest, res: Response) => {
    const { status, adminResponse } = req.body as { status?: string; adminResponse?: string };
    db.prepare('UPDATE complaints SET status = ?, admin_response = ? WHERE id = ?').run(
      status || 'پاسخ داده شده',
      adminResponse || '',
      Number(req.params.id)
    );
    res.json({ message: 'پاسخ شکایت ثبت شد.' });
  });

  router.get(
    '/admin/audit-logs',
    authMiddleware,
    requireRoles('super_admin', 'org_manager'),
    (_req: AuthenticatedRequest, res: Response) => {
      const logs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 120').all();
      res.json({ logs });
    }
  );

  router.get(
    '/admin/settings',
    authMiddleware,
    requireRoles('super_admin'),
    (_req: AuthenticatedRequest, res: Response) => {
      const settings = db.prepare('SELECT * FROM system_settings ORDER BY key ASC').all();
      res.json({ settings });
    }
  );

  router.put(
    '/admin/settings',
    authMiddleware,
    requireRoles('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const { settings } = req.body as { settings?: Array<{ key: string; value: string }> };
      if (!Array.isArray(settings)) {
        res.status(400).json({ error: 'فرمت تنظیمات نامعتبر است.' });
        return;
      }
      const stmt = db.prepare(
        "INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')"
      );
      db.transaction(() => {
        for (const item of settings) {
          if (item.key && typeof item.value === 'string') {
            stmt.run(item.key, item.value);
          }
        }
      })();
      logAudit(db, {
        actorId: req.auth!.sub,
        actorUsername: req.auth!.username,
        action: 'SYSTEM_SETTINGS_UPDATED',
        resourceType: 'system_settings',
        details: 'به‌روزرسانی پیکربندی عمومی سامانه',
        ipAddress: extractClientIp(req),
      });
      res.json({ message: 'تنظیمات سامانه ذخیره شد.' });
    }
  );

  router.get(
    '/admin/backup',
    authMiddleware,
    requireRoles('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const snapshot = {
        exportedAt: new Date().toISOString(),
        roles: db.prepare('SELECT * FROM roles').all(),
        usersCount: (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c,
        cases: db.prepare('SELECT id, case_code, status, created_at FROM individual_cases').all(),
        coupleCases: db.prepare('SELECT id, case_code, status, created_at FROM couple_cases').all(),
        sponsors: db.prepare('SELECT * FROM sponsors').all(),
        settings: db.prepare('SELECT * FROM system_settings').all(),
      };
      logAudit(db, {
        actorId: req.auth!.sub,
        actorUsername: req.auth!.username,
        action: 'DATABASE_BACKUP_EXPORTED',
        resourceType: 'system',
        details: 'خروجی پشتیبان ساختاری پایگاه داده دریافت شد.',
        ipAddress: extractClientIp(req),
        severity: 'warning',
      });
      res.json(snapshot);
    }
  );

  return router;
}
