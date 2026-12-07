import { describe, expect, it } from 'vitest';
import {
  buildCopyToken,
  buildPairingUrl,
  compressSignalPayload,
  decompressSignalPayload,
  filterHostOnlySdp,
} from '../sdpCompressor';

describe('sdpCompressor', () => {
  const sampleSdp = [
    'v=0',
    'o=- 12345 2 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    'a=candidate:1 1 udp 2122260223 192.168.43.10 54321 typ host generation 0',
    'a=candidate:2 1 udp 2122194687 a1b2c3d4.local 54322 typ host generation 0',
    'a=candidate:3 1 udp 1686052607 203.0.113.5 54323 typ srflx raddr 192.168.43.10 rport 54321',
    'a=candidate:4 1 udp 41885439 198.51.100.2 3478 typ relay raddr 203.0.113.5 rport 54323',
    'a=end-of-candidates',
  ].join('\r\n');

  it('keeps LAN IPv4 and .local mDNS host candidates while stripping srflx and relay', () => {
    const filtered = filterHostOnlySdp(sampleSdp);
    expect(filtered).toContain('192.168.43.10');
    expect(filtered).toContain('a1b2c3d4.local');
    expect(filtered).not.toContain('typ srflx');
    expect(filtered).not.toContain('typ relay');
  });

  it('round-trips compressed payloads via raw Base64URL, SC1 token, and /pair?d= URL', () => {
    const encoded = compressSignalPayload({
      v: 1,
      type: 'offer',
      sdp: sampleSdp,
      songbankId: 'bank-123',
      senderName: 'MD Alex',
    });

    const fromRaw = decompressSignalPayload(encoded);
    expect(fromRaw.type).toBe('offer');
    expect(fromRaw.songbankId).toBe('bank-123');
    expect(fromRaw.sdp).toContain('a1b2c3d4.local');
    expect(fromRaw.sdp).not.toContain('typ srflx');

    const fromCopyToken = decompressSignalPayload(buildCopyToken(encoded));
    expect(fromCopyToken.senderName).toBe('MD Alex');

    const fromUrl = decompressSignalPayload(buildPairingUrl('https://syncchord.pages.dev', encoded));
    expect(fromUrl.songbankId).toBe('bank-123');
  });
});
