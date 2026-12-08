import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Radio } from 'lucide-react';
import { OfflineQrModal } from '../components/stage/OfflineQrModal';
import { getStageName, setStageName } from '../lib/deviceIdentity';
import { decompressSignalPayload } from '../lib/sdpCompressor';
import { useDualBridgeSync } from '../sync/useDualBridgeSync';

export function PairRedirectPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const rawToken = searchParams.get('d') ?? '';
  const [stageName, setStageNameState] = useState(() => getStageName() || 'Band Member');

  const decodedMeta = useMemo(() => {
    if (!rawToken) return null;
    try {
      return decompressSignalPayload(rawToken);
    } catch {
      return null;
    }
  }, [rawToken]);

  const targetBankId = decodedMeta?.songbankId ?? '';
  const { webrtcTransport, transferProgress, disconnectMesh } = useDualBridgeSync({
    songbankId: targetBankId,
    realtimeTopic: '',
    memberId: `p2p-${Math.random().toString(36).slice(2, 8)}`,
    stageName,
    role: 'viewer',
  });

  useEffect(() => {
    if (transferProgress.status === 'complete' && targetBankId) {
      const timer = window.setTimeout(() => {
        navigate(`/bank/${targetBankId}/stage`);
      }, 900);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [transferProgress.status, targetBankId, navigate]);

  return (
    <main className="safe-pt safe-pb mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-5 px-4 py-10">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-xl">
        <div className="flex items-center gap-2.5">
          <Radio className="h-5 w-5 text-amber-400" />
          <h1 className="text-lg font-bold text-zinc-50">Stage Hotspot Deep-Link Pairing</h1>
        </div>

        <div className="mt-4">
          <label htmlFor="pair-stage-name" className="text-xs font-semibold text-zinc-400">
            Your Stage Name
          </label>
          <input
            id="pair-stage-name"
            type="text"
            value={stageName}
            onChange={(e) => {
              setStageNameState(e.target.value);
              setStageName(e.target.value);
            }}
            className="mt-1 min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 sm:text-sm"
          />
        </div>

        {!decodedMeta || !targetBankId ? (
          <p className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            Missing or invalid Offer token in URL. Open Live Stage or Home to pair manually.
          </p>
        ) : (
          <p className="mt-4 text-xs text-zinc-300">
            Pairing with <span className="font-semibold text-amber-300">{decodedMeta.senderName || 'Host'}</span>.
            Generate your Answer QR below and let them scan it back.
          </p>
        )}

        <div className="mt-4 flex items-center justify-between">
          <Link
            to="/app"
            className="inline-flex min-h-[44px] items-center text-xs text-zinc-400 hover:text-zinc-200"
          >
            Back to Workspace
          </Link>
          {targetBankId && (
            <Link
              to={`/bank/${targetBankId}/stage`}
              className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-amber-300"
            >
              Go to Stage
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {targetBankId && (
        <OfflineQrModal
          isOpen
          transport={webrtcTransport}
          initialOfferToken={rawToken}
          transferProgress={transferProgress}
          onDisconnectMesh={disconnectMesh}
          onClose={() => navigate('/app')}
        />
      )}
    </main>
  );
}
