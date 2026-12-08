export interface RpcError {
  message: string;
}

export interface RpcResult {
  data: unknown;
  error: RpcError | null;
  isNetworkError?: boolean;
}

export interface RpcClient {
  rpc(fn: string, params?: Record<string, unknown>): Promise<RpcResult>;
}

const offlineOnlyFlag =
  (import.meta.env.VITE_OFFLINE_ONLY as string | undefined)?.trim().toLowerCase() === 'true';

const configuredApiBase =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') ?? '';

export const isCloudBackendConfigured = !offlineOnlyFlag;

/**
 * Returns the HTTP base URL for Cloudflare Worker RPC requests (empty string = same-origin).
 */
export function getApiBaseUrl(): string {
  return configuredApiBase;
}

/**
 * Returns the WebSocket origin (`wss://...` or `ws://...`) for Cloudflare Durable Object rooms.
 */
export function getWsBaseUrl(): string {
  if (configuredApiBase) {
    return configuredApiBase.replace(/^http/i, 'ws');
  }
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}`;
  }
  return 'ws://127.0.0.1:8787';
}

/**
 * Returns an RpcClient backed by Cloudflare Worker + D1 `/api/rpc/:fn`,
 * or `null` when explicitly running in offline-only mode.
 */
export function getRpcClient(): RpcClient | null {
  if (!isCloudBackendConfigured) {
    return null;
  }

  return {
    async rpc(fn: string, params: Record<string, unknown> = {}): Promise<RpcResult> {
      try {
        const res = await fetch(`${getApiBaseUrl()}/api/rpc/${encodeURIComponent(fn)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });

        const parsed = (await res.json()) as { data?: unknown; error?: RpcError | null };
        if (!res.ok || parsed.error) {
          return {
            data: null,
            error: { message: parsed.error?.message || `Request failed (${res.status})` },
            isNetworkError: res.status >= 502 && res.status <= 504,
          };
        }

        return { data: parsed.data ?? null, error: null };
      } catch (err: unknown) {
        return {
          data: null,
          error: { message: err instanceof Error ? err.message : 'Network error' },
          isNetworkError: true,
        };
      }
    },
  };
}
