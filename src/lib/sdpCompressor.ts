import { deflate, inflate } from 'pako';

export interface SignalPayload {
  v: 1;
  type: 'offer' | 'answer';
  sdp: string;
  songbankId?: string;
  senderName?: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Waits for WebRTC ICE gathering to complete or times out after `timeoutMs` (default 2.5s)
 * so offline mobile browsers (e.g. iOS Safari) never hang indefinitely.
 */
export function waitForIceGathering(
  pc: RTCPeerConnection,
  timeoutMs = 2500,
): Promise<void> {
  if (pc.iceGatheringState === 'complete') {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange', onChange);
      resolve();
    };

    const onChange = () => {
      if (pc.iceGatheringState === 'complete') {
        finish();
      }
    };

    const timer = window.setTimeout(finish, timeoutMs);
    pc.addEventListener('icegatheringstatechange', onChange);
  });
}

/**
 * Preserves host candidates (both LAN IPv4 and browser `.local` mDNS host candidates)
 * while stripping external `srflx`, `prflx`, and `relay` ICE candidates.
 */
export function filterHostOnlySdp(sdp: string): string {
  const lines = sdp.replace(/\r\n/g, '\n').split('\n');
  const filtered = lines.filter((line) => {
    if (!line.startsWith('a=candidate:')) {
      return true;
    }
    return /\styp\s+host(?:\s|$)/i.test(line);
  });
  return filtered.join('\r\n');
}

/**
 * Compresses an Offer/Answer payload with pako deflate + Base64URL for QR or copy/paste.
 */
export function compressSignalPayload(payload: SignalPayload): string {
  const compacted: SignalPayload = {
    ...payload,
    sdp: filterHostOnlySdp(payload.sdp),
  };
  const json = JSON.stringify(compacted);
  const compressed = deflate(json);
  return bytesToBase64Url(compressed);
}

/**
 * Extracts and decompresses a pairing payload from:
 * - Full URL (`/pair?d=<token>` or `https://host/pair?d=<token>`)
 * - Copy/paste token (`SC1:<token>`)
 * - Raw Base64URL string
 */
export function decompressSignalPayload(rawInput: string): SignalPayload {
  let token = rawInput.trim();
  if (!token) {
    throw new Error('Pairing code is empty.');
  }

  if (token.startsWith('http://') || token.startsWith('https://') || token.includes('/pair?')) {
    try {
      const url = token.startsWith('http')
        ? new URL(token)
        : new URL(token, 'https://syncchord.local');
      const d = url.searchParams.get('d');
      if (d) {
        token = d.trim();
      }
    } catch {
      // Fall through to raw/prefix parsing
    }
  }

  if (token.toUpperCase().startsWith('SC1:')) {
    token = token.slice(4).trim();
  }

  const bytes = base64UrlToBytes(token);
  const json = inflate(bytes, { toText: true });
  const parsed = JSON.parse(json) as SignalPayload;

  if (!parsed || (parsed.type !== 'offer' && parsed.type !== 'answer') || !parsed.sdp) {
    throw new Error('Invalid SyncChord pairing token.');
  }
  return parsed;
}

export function buildPairingUrl(origin: string, encodedToken: string): string {
  const base = origin.replace(/\/+$/, '');
  return `${base}/pair?d=${encodeURIComponent(encodedToken)}`;
}

export function buildCopyToken(encodedToken: string): string {
  return `SC1:${encodedToken}`;
}
