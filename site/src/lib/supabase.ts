import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key';

export const supabase = createClient(url, anon, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export function getAccessToken(): string | null {
  // supabase-js يخزن الجلسة في localStorage
  try {
    return (window as unknown as { __tok?: string }).__tok ?? null;
  } catch {
    return null;
  }
}
