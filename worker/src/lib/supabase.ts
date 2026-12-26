import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Context } from 'hono';

export interface Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  MEDIA_BUCKET: string;
  PUBLIC_MEDIA_BUCKET: string;
  PUBLIC_MEDIA_HOST: string;
  SESSION_PEPPER: string;
  OWNER_EMAIL?: string;
  AUTHEVO_API_KEY?: string;
  ASSETS: Fetcher;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    actor: import('./session').Actor;
  };
};

export type Ctx = Context<AppEnv>;

// عميل service_role — بدون حالة، جديد لكل طلب
export function svc(c: Ctx): SupabaseClient {
  return createClient(c.env.SUPABASE_URL, c.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
