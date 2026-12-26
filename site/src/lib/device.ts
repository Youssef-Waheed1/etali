// اسم جهاز مفهوم بدل User-Agent الخام
export function deviceLabelFromUA(ua?: string): string {
  const s = ua ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  let os = '';
  if (/iphone/i.test(s)) os = 'آيفون';
  else if (/ipad/i.test(s)) os = 'آيباد';
  else if (/android/i.test(s)) os = 'أندرويد';
  else if (/windows/i.test(s)) os = 'كمبيوتر ويندوز';
  else if (/mac os|macintosh/i.test(s)) os = 'ماك';
  else if (/linux/i.test(s)) os = 'لينكس';

  let browser = '';
  if (/edg\//i.test(s)) browser = 'إيدج';
  else if (/opr\/|opera/i.test(s)) browser = 'أوبرا';
  else if (/crios/i.test(s)) browser = 'كروم';
  else if (/chrome\//i.test(s) && !/chromium/i.test(s)) browser = 'كروم';
  else if (/firefox\/|fxios/i.test(s)) browser = 'فايرفوكس';
  else if (/safari\//i.test(s) && !/chrome|chromium|android/i.test(s)) browser = 'سفاري';
  else if (/samsungbrowser/i.test(s)) browser = 'سامسونج';

  if (os && browser) return `${os} — ${browser}`;
  if (os) return os;
  if (browser) return browser;
  return 'جهاز';
}

// لو الاسم المخزّن User-Agent خام، نحوّله لاسم مفهوم. غير كده نرجّعه زي ما هو.
export function friendlyDeviceName(label?: string | null): string {
  const raw = (label ?? '').trim();
  if (!raw) return 'جهاز';
  const looksLikeUA = /mozilla|applewebkit|chrome\/|safari\/|firefox\/|windows nt|mac os x|linux;|android/i.test(raw);
  if (!looksLikeUA) return raw.slice(0, 40);
  return deviceLabelFromUA(raw);
}
