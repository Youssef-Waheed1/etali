import { createClient } from '@supabase/supabase-js';
import type { Env } from './supabase';

// التخزين على Supabase Storage (بدون R2 لأنه يحتاج وسيلة دفع).
// course-media خاص (روابط موقعة)، course-public عام (بوسترات فقط).
function storage(env: Env) {
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage;
}

// رابط GET موقّع (validity بالثواني) — للباكت الخاص بس
export async function presignGet(env: Env, key: string, expiresIn: number): Promise<string> {
  const { data, error } = await storage(env).from(env.MEDIA_BUCKET).createSignedUrl(key, expiresIn);
  if (error || !data?.signedUrl) throw new Error('MEDIA_SIGN_FAILED');
  return data.signedUrl;
}

// رابط PUT موقّع لرفع الأدمن المباشر
export async function presignPut(
  env: Env,
  bucket: string,
  key: string,
  _expiresIn: number
): Promise<string> {
  const { data, error } = await storage(env).from(bucket).createSignedUploadUrl(key);
  if (error || !data?.signedUrl) throw new Error('MEDIA_SIGN_FAILED');
  return data.signedUrl;
}

// حذف ملف قديم (best-effort)
export async function removeObject(env: Env, bucket: string, key: string): Promise<void> {
  const { error } = await storage(env).from(bucket).remove([key]);
  if (error) console.error('MEDIA_REMOVE_FAILED', error.message);
}

// فحص وجود الملف وحجمه بعد الرفع
export async function headObject(
  env: Env,
  bucket: string,
  key: string
): Promise<{ exists: boolean; size: number }> {
  const slash = key.lastIndexOf('/');
  const dir = slash >= 0 ? key.slice(0, slash) : '';
  const name = slash >= 0 ? key.slice(slash + 1) : key;
  const { data, error } = await storage(env).from(bucket).list(dir, { search: name, limit: 20 });
  if (error || !data) return { exists: false, size: 0 };
  const file = data.find((f) => f.name === name);
  if (!file) return { exists: false, size: 0 };
  const size = Number((file.metadata as { size?: number } | null)?.size ?? 0);
  return { exists: true, size: Number.isFinite(size) ? size : 0 };
}
