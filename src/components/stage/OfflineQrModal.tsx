import { useEffect, useId, useState } from 'react';
import { Camera, Check, CheckCircle2, Copy, Power, QrCode, Radio } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Html5Qrcode } from 'html5-qrcode';
import { buildCopyToken, buildPairingUrl } from '../../lib/sdpCompressor';
import type { SyncTransferProgress } from '../../sync/types';
import type { WebRtcMeshTransport } from '../../sync/webrtcQrTransport';
import { ModalSheet } from '../ui/ModalSheet';

interface OfflineQrModalProps {
  isOpen: boolean;
  transport: WebRtcMeshTransport | null;
  initialOfferToken?: string;
  transferProgress?: SyncTransferProgress;
  onDisconnectMesh?: () => void;
  onClose: () => void;
  onPaired?: (songbankId?: string) => void;
}

type ModalTab = 'host' | 'join';

export function OfflineQrModal({
  isOpen,
  transport,
  initialOfferToken,
  transferProgress,
  onDisconnectMesh,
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
    <ModalSheet
      isOpen={isOpen}
      onClose={() => {
        setScanning(false);
        onClose();
      }}
      title="Offline Hotspot Sync (Sync Once or Live)"
      subtitle="Transfer missing charts over a phone hotspot with zero internet, then disconnect or stay synced."
      icon={<Radio className="h-5 w-5 text-amber-400" />}
      closeLabel="Close P2P pairing modal"
      maxWidth="lg"
    >
      <div>
        {transferProgress?.status === 'syncing' && (
          <div className="mb-4 space-y-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-100">
            <div className="flex items-center justify-between font-semibold">
              <span>
                Downloading offline charts{transferProgress.peerName ? ` from ${transferProgress.peerName}` : ''}...
              </span>
              <span className="font-mono text-amber-300">
                {transferProgress.songsReceived}/{transferProgress.songsTotal} songs
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-zinc-950">
              <div
                className="h-full rounded-full bg-amber-400 transition-all"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round(
                      ((transferProgress.songsReceived + transferProgress.setlistsReceived) /
                        Math.max(1, transferProgress.songsTotal + transferProgress.setlistsTotal)) *
                        100,
                    ),
                  )}%`,
                }}
              />
            </div>
          </div>
        )}

        {transferProgress?.status === 'complete' && (
          <div className="mb-4 space-y-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs text-emerald-100">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div>
                <p className="font-bold text-emerald-200">
                  All charts saved offline — good to go!
                </p>
                <p className="mt-0.5 text-emerald-200/80">
                  Synced {transferProgress.songsTotal} song
                  {transferProgress.songsTotal === 1 ? '' : 's'} and{' '}
                  {transferProgress.setlistsTotal} setlist
                  {transferProgress.setlistsTotal === 1 ? '' : 's'} onto this device. You can safely
                  disconnect to save battery or stay connected for live MD cues.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {onDisconnectMesh && (
                <button
                  type="button"
                  onClick={() => {
                    setScanning(false);
                    onDisconnectMesh();
                    onClose();
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                >
                  <Power className="h-3.5 w-3.5" />
                  Done — Disconnect &amp; Play
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setScanning(false);
                  onClose();
                }}
                className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-emerald-500/40 bg-zinc-950/70 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-zinc-900"
              >
                Keep Live Sync On
              </button>
            </div>
          </div>
        )}

        <div className="grid w-full grid-cols-2 rounded-xl bg-zinc-950 p-1 ring-1 ring-zinc-800">
          <button
            type="button"
            onClick={() => {
              setScanning(false);
              setTab('host');
            }}
            className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
              tab === 'host' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300'
            }`}
          >
            1. Host Peer (Offer)
          </button>
          <button
            type="button"
            onClick={() => {
              setScanning(false);
              setTab('join');
            }}
            className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
              tab === 'join' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300'
            }`}
          >
            2. Joiner (Scan)
          </button>
        </div>

        {scanning && (
          <div className="mt-4 space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
            <div id={scannerRegionId} className="overflow-hidden rounded-lg" />
            <button
              type="button"
              onClick={() => setScanning(false)}
              className="min-h-[44px] w-full rounded-lg bg-zinc-800 py-2 text-xs font-semibold text-zinc-200"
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
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
              >
                <QrCode className="h-4 w-4" />
                {busy ? 'Gathering Hotspot IPs...' : 'Generate Offer QR'}
              </button>
            ) : (
              <>
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                  <div className="max-w-full rounded-xl bg-white p-3">
                    <QRCodeSVG value={buildPairingUrl(origin, offerToken)} size={180} className="h-auto w-full max-w-[180px]" />
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(buildCopyToken(offerToken))}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-zinc-800 px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied Offer Token' : 'Copy Offer Token (Fallback)'}
                  </button>
                </div>

                <form onSubmit={handleAcceptAnswer} className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="host-answer-input" className="text-xs font-semibold text-zinc-300">
                      Step 3: Scan or Paste Joiner&apos;s Answer
                    </label>
                    <button
                      type="button"
                      onClick={() => setScanning((s) => !s)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1 text-xs font-medium text-amber-300 hover:bg-zinc-700"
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
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 p-2.5 font-mono text-base text-zinc-100 sm:text-xs"
                  />
                  <button
                    type="submit"
                    disabled={!answerInput.trim() || busy}
                    className="min-h-[44px] w-full rounded-xl bg-emerald-500 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="joiner-offer-input" className="text-xs font-semibold text-zinc-300">
                  Step 1: Scan or Paste Host&apos;s Offer
                </label>
                <button
                  type="button"
                  onClick={() => setScanning((s) => !s)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1 text-xs font-medium text-amber-300 hover:bg-zinc-700"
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
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 p-2.5 font-mono text-base text-zinc-100 sm:text-xs"
              />
              <button
                type="submit"
                disabled={!offerInput.trim() || !transport || busy}
                className="min-h-[44px] w-full rounded-xl bg-amber-500 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
              >
                {busy ? 'Building Answer...' : 'Generate Answer QR'}
              </button>
            </form>

            {answerToken && (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                <div className="max-w-full rounded-xl bg-white p-3">
                  <QRCodeSVG value={buildCopyToken(answerToken)} size={180} className="h-auto w-full max-w-[180px]" />
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(buildCopyToken(answerToken))}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-zinc-800 px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied Answer Token' : 'Copy Answer Token'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
