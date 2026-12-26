import { supabase } from './supabase';
import { api } from './api';

// ترجمة رسايل سوبابيز الإنجليزية لرسايل عربي بسيطة
export function authErrorAr(message?: string | null): string {
  const m = (message ?? '').toLowerCase();
  if (m.includes('invalid login credentials')) return 'الإيميل أو الباسورد غلط.';
  if (m.includes('user already registered') || m.includes('already been registered')) return 'الإيميل ده مسجل قبل كده.';
  if (m.includes('password should be at least') || m.includes('password is too short')) return 'الباسورد لازم 8 حروف على الأقل.';
  if (m.includes('email not confirmed')) return 'لازم تأكد الإيميل الأول من اللينك اللي اتبعتلك.';
  if (m.includes('invalid email') || m.includes('unable to validate email')) return 'الإيميل مش صحيح.';
  if (m.includes('rate limit') || m.includes('too many')) return 'جربت كتير. استنى شوية وجرب تاني.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'مشكلة في النت. جرب تاني.';
  if (m.includes('different from the old password') || m.includes('should be different')) return 'الباسورد الجديد لازم يختلف عن القديم.';
  return 'حصل خطأ. جرب تاني.';
}

export function passwordProblem(pw: string, confirm?: string): string | null {
  if (pw.length < 8) return 'الباسورد لازم 8 حروف على الأقل.';
  if (pw.length > 72) return 'الباسورد أطول من اللازم.';
  if (confirm !== undefined && pw !== confirm) return 'الباسورد والتأكيد مش متطابقين.';
  return null;
}

// تسجيل خروج: يلغي الجلسة على السيرفر، يلغي جلسة سوبابيز، ويرجع لصفحة الدخول
export async function logoutAndGo(): Promise<void> {
  try {
    await api('/api/session/end', { method: 'POST' });
  } catch {}
  try {
    await supabase.auth.signOut();
  } catch {}
  sessionStorage.removeItem('device_limit');
  window.location.href = '/login/';
}
