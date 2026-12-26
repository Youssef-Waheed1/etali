import type { Ctx } from './supabase';
import { svc } from './supabase';

export async function audit(
  c: Ctx,
  actor: string | null,
  action: string,
  target: string | null,
  details: Record<string, unknown> = {}
): Promise<void> {
  const ip = c.req.header('cf-connecting-ip') ?? null;
  const { error } = await svc(c).from('admin_audit').insert({ actor, action, target, details, ip });
  if (error) console.error('audit insert failed', error.message);
}
