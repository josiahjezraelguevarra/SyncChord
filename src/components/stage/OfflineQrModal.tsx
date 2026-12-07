import { useEffect, useId, useState } from 'react';
import { Camera, Check, Copy, QrCode, Radio, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Html5Qrcode } from 'html5-qrcode';
import { buildCopyToken, buildPairingUrl } from '../../lib/sdpCompressor';
import type { WebRtcMeshTransport } from '../../sync/webrtcQrTransport';

interface OfflineQrModalProps {
  isOpen: boolean;
  transport: WebRtcMeshTransport | null;
  initialOfferToken?: string;
  onClose: () => void;
  onPaired?: (songbankId?: string) => void;
}

type ModalTab = 'host' | 'join';

export function OfflineQrModal({
  isOpen,
  transport,
  initialOfferToken,
  onClose,
  onPaired,
}: OfflineQrModalProps) {
  const scannerRegionId = useId().replace(/:/g, '_');
  const [tab, setTab] = useState<ModalTab>(initialOfferToken ? 'join' : 'host');

  // Host state
  const [pendingPeerId, setPendingPeerId] = useState<string | null>(null);
  const [offerToken, setOfferToken] = useState<string>('');
  const [answerInput, setAnswerInput] = useState('');

  // Joiner state
  const [offerInput, setOfferInput] = useState(initialOfferToken ?? '');
  const [answerToken, setAnswerToken] = useState('');

  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setStatusMessage(null);
    if (initialOfferToken) {
      setTab('join');
      setOfferInput(initialOfferToken);
    }
  }, [isOpen, initialOfferToken]);

  useEffect(() => {
    if (!isOpen || !scanning) {
      return;
    }

    let active = true;
    const qrScanner = new Html5Qrcode(scannerRegionId);

    void qrScanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          if (!active) return;
          if (tab === 'host') {
            setAnswerInput(decodedText);
          } else {
            setOfferInput(decodedText);
          }
          setScanning(false);
        },
        () => {
          // Ignore per-frame scan misses
        },
      )
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? `Camera unavailable (${err.message}). Use the copy/paste pairing token below.`
            : 'Camera unavailable. Use the copy/paste pairing token below.',
        );
        setScanning(false);
      });

    return () => {
      active = false;
      void qrScanner
        .stop()
        .then(() => qrScanner.clear())
        .catch(() => {
          // Ignore if scanner never finished starting
        });
    };
  }, [isOpen, scanning, scannerRegionId, tab]);

  if (!isOpen) {
    return null;
  }

  async function handleGenerateOffer() {
    if (!transport || busy) return;
    setError(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      const session = await transport.createHostOffer();
      setPendingPeerId(session.peerId);
      setOfferToken(session.encodedOffer);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to generate Offer.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAcceptAnswer(e: React.FormEvent) {
    e.preventDefault();
    if (!transport || !pendingPeerId || !answerInput.trim() || busy) return;
    setError(null);
    setBusy(true);
    try {
      await transport.acceptHostAnswer(pendingPeerId, answerInput);
      setStatusMessage('Peer connected over Hotspot WebRTC!');
      setPendingPeerId(null);
      setOfferToken('');
      setAnswerInput('');
      onPaired?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid Answer token.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAcceptOffer(e: React.FormEvent) {
    e.preventDefault();
    if (!transport || !offerInput.trim() || busy) return;
    setError(null);
    setBusy(true);
    try {
      const session = await transport.acceptOfferAndCreateAnswer(offerInput);
      setAnswerToken(session.encodedAnswer);
      setStatusMessage('Answer generated! Have the Host scan or paste this back.');
      onPaired?.(session.songbankId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid Offer token.');
    } finally {
      setBusy(false);
    }
  }

  async function copyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://syncchord.app';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-qr-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setScanning(false);
          onClose();
        }
      }}
    >
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Radio className="h-5 w-5 text-amber-400" />
            <div>
              <h2 id="offline-qr-title" className="text-lg font-bold text-zinc-50">
                Hotspot P2P Pairing (Mesh WebRTC)
              </h2>
              <p className="text-xs text-zinc-400">
                Pair devices over a phone Wi-Fi hotspot with zero internet.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setScanning(false);
              onClose();
            }}
            aria-label="Close P2P pairing modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 inline-flex w-full rounded-xl bg-zinc-950 p-1 ring-1 ring-zinc-800">
          <button
            type="button"
            onClick={() => {
              setScanning(false);
              setTab('host');
            }}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
              tab === 'host' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300'
            }`}
          >
            1. Host Peer (Show Offer)
          </button>
          <button
            type="button"
            onClick={() => {
              setScanning(false);
              setTab('join');
            }}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
              tab === 'join' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300'
            }`}
          >
            2. Joiner (Scan Offer)
          </button>
        </div>

        {scanning && (
          <div className="mt-4 space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
            <div id={scannerRegionId} className="overflow-hidden rounded-lg" />
            <button
              type="button"
              onClick={() => setScanning(false)}
              className="w-full rounded-lg bg-zinc-800 py-1.5 text-xs font-semibold text-zinc-200"
            >
              Stop Camera
            </button>
          </div>
        )}

        {error && (
          <p className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </p>
        )}
        {statusMessage && (
          <p className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            {statusMessage}
          </p>
        )}

        {tab === 'host' && (
          <div className="mt-4 space-y-4">
            {!offerToken ? (
              <button
                type="button"
                onClick={() => void handleGenerateOffer()}
                disabled={!transport || busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
              >
                <QrCode className="h-4 w-4" />
                {busy ? 'Gathering Hotspot IPs...' : 'Generate Offer QR'}
              </button>
            ) : (
              <>
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                  <div className="rounded-xl bg-white p-3">
                    <QRCodeSVG value={buildPairingUrl(origin, offerToken)} size={180} />
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(buildCopyToken(offerToken))}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied Offer Token' : 'Copy Offer Token (Fallback)'}
                  </button>
                </div>

                <form onSubmit={handleAcceptAnswer} className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="host-answer-input" className="text-xs font-semibold text-zinc-300">
                      Step 3: Scan or Paste Joiner&apos;s Answer
                    </label>
                    <button
                      type="button"
                      onClick={() => setScanning((s) => !s)}
                      className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-medium text-amber-300"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Scan Answer QR
                    </button>
                  </div>
                  <textarea
                    id="host-answer-input"
                    rows={2}
                    value={answerInput}
                    onChange={(e) => setAnswerInput(e.target.value)}
                    placeholder="Paste SC1:... answer token here"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 p-2.5 font-mono text-xs text-zinc-100"
                  />
                  <button
                    type="submit"
                    disabled={!answerInput.trim() || busy}
                    className="w-full rounded-xl bg-emerald-500 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    Complete Connection
                  </button>
                </form>
              </>
            )}
          </div>
        )}

        {tab === 'join' && (
          <div className="mt-4 space-y-4">
            <form onSubmit={handleAcceptOffer} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label htmlFor="joiner-offer-input" className="text-xs font-semibold text-zinc-300">
                  Step 1: Scan or Paste Host&apos;s Offer
                </label>
                <button
                  type="button"
                  onClick={() => setScanning((s) => !s)}
                  className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-medium text-amber-300"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Scan Offer QR
                </button>
              </div>
              <textarea
                id="joiner-offer-input"
                rows={2}
                value={offerInput}
                onChange={(e) => setOfferInput(e.target.value)}
                placeholder="Paste SC1:... offer token or /pair?d=... URL"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 p-2.5 font-mono text-xs text-zinc-100"
              />
              <button
                type="submit"
                disabled={!offerInput.trim() || !transport || busy}
                className="w-full rounded-xl bg-amber-500 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
              >
                {busy ? 'Building Answer...' : 'Generate Answer QR'}
              </button>
            </form>

            {answerToken && (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                <div className="rounded-xl bg-white p-3">
                  <QRCodeSVG value={buildCopyToken(answerToken)} size={180} />
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(buildCopyToken(answerToken))}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied Answer Token' : 'Copy Answer Token'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
