import { responderAlertas } from '../src/lib/alertasSmn';

export const config = { runtime: 'edge' };

const env = ((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env) ?? {};

export default function handler(): Promise<Response> {
  const url =
    env.SUPABASE_URL ||
    env.NEXT_PUBLIC_SUPABASE_URL ||
    env.VITE_SUPABASE_URL;

  const anonKey =
    env.SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    env.SUPABASE_PUBLISHABLE_KEY ||
    env.VITE_SUPABASE_ANON_KEY ||
    env.VITE_SUPABASE_PUBLISHABLE_KEY;

  return responderAlertas({ url, anonKey });
}
