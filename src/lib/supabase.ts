import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface RpcError {
  message: string;
}

export interface RpcResult {
  data: unknown;
  error: RpcError | null;
}

export interface RpcClient {
  rpc(fn: string, params?: Record<string, unknown>): Promise<RpcResult>;
}

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export const isSupabaseConfigured = supabaseUrl.length > 0 && supabaseAnonKey.length > 0;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  : null;

/**
 * Adapts the Supabase JS client (or returns null when unconfigured) into a lightweight RpcClient.
 */
export function getRpcClient(client: SupabaseClient | null = supabase): RpcClient | null {
  if (!client) {
    return null;
  }
  return {
    async rpc(fn: string, params?: Record<string, unknown>): Promise<RpcResult> {
      const { data, error } = await client.rpc(fn, params);
      return {
        data,
        error: error ? { message: error.message } : null,
      };
    },
  };
}
