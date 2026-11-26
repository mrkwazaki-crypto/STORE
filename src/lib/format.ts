const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

export function formatToman(amount: number): string {
  const formatted = new Intl.NumberFormat('fa-IR').format(Math.round(amount || 0));
  return `${formatted} تومان`;
}

export function formatJalaliDate(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const normalized = isoDate.includes('T') ? isoDate : `${isoDate.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return toPersianDigits(isoDate);
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date);
  } catch {
    return toPersianDigits(isoDate);
  }
}

export function formatJalaliDateTime(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const normalized = isoDate.includes('T') ? isoDate : `${isoDate.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return toPersianDigits(isoDate);
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return toPersianDigits(isoDate);
  }
}

export function getRiskMeta(level: string): {
  label: string;
  guidance: string;
  textClass: string;
  surfaceClass: string;
} {
  switch (level) {
    case 'سبز':
      return {
        label: 'وضعیت سبز · آمادگی مطلوب',
        guidance: 'هم‌سویی مناسب؛ ادامه مسیر آموزشی توصیه می‌شود.',
        textClass: 'text-emerald-800',
        surfaceClass: 'bg-emerald-50 border-emerald-200',
      };
    case 'زرد':
      return {
        label: 'وضعیت زرد · نیازمند تقویت',
        guidance: 'برخی محورها نیازمند گفتگوی بیشتر و مطالعه جلسات مرتبط است.',
        textClass: 'text-amber-800',
        surfaceClass: 'bg-amber-50 border-amber-200',
      };
    case 'نارنجی':
      return {
        label: 'وضعیت نارنجی · نیاز به مشاوره',
        guidance: 'پیشنهاد می‌شود پیش از تصمیم نهایی با مشاور متخصص گفتگو کنید.',
        textClass: 'text-orange-800',
        surfaceClass: 'bg-orange-50 border-orange-200',
      };
    default:
      return {
        label: 'وضعیت قرمز · مداخله و همراهی فوری',
        guidance: 'نیاز به بررسی فوری توسط متخصص یا فعال‌سازی پروتکل ایمنی.',
        textClass: 'text-rose-800',
        surfaceClass: 'bg-rose-50 border-rose-200',
      };
  }
}
