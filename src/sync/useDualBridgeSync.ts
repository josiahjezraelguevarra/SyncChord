import { useCallback, useEffect, useRef, useState } from 'react';
import { db, type MemberRole } from '../db/dexie';
import { DualBridgeEngine } from './bridgeCore';
import { CloudflareRoomTransport } from './cloudflareWsTransport';
import type { LiveRoomState, PeerInfo, SyncTransferProgress, TransportMode } from './types';
import { WebRtcMeshTransport } from './webrtcQrTransport';

export interface UseDualBridgeSyncParams {
  songbankId: string;
  realtimeTopic: string;
  memberId: string;
  stageName: string;
  role: MemberRole;
  initialState?: LiveRoomState | null;
}

const IDLE_TRANSFER: SyncTransferProgress = {
  status: 'idle',
  songsReceived: 0,
  songsTotal: 0,
  setlistsReceived: 0,
  setlistsTotal: 0,
};

export function useDualBridgeSync(params: UseDualBridgeSyncParams) {
  const [liveState, setLiveState] = useState<LiveRoomState | null>(params.initialState ?? null);
  const [peers, setPeers] = useState<PeerInfo[]>([]);
  const [transportMode, setTransportMode] = useState<TransportMode>('offline');
  const [isBridgeNode, setIsBridgeNode] = useState(false);
  const [hydratedVersion, setHydratedVersion] = useState(0);
  const [transferProgress, setTransferProgress] = useState<SyncTransferProgress>(IDLE_TRANSFER);

  const engineRef = useRef<DualBridgeEngine | null>(null);
  const meshRef = useRef<WebRtcMeshTransport | null>(null);
  const [webrtcTransport, setWebrtcTransport] = useState<WebRtcMeshTransport | null>(null);

  useEffect(() => {
    if (!params.songbankId) {
      return;
    }

    const cloud = new CloudflareRoomTransport(
      params.realtimeTopic,
      params.memberId,
      params.stageName,
      params.role,
    );
    const mesh = new WebRtcMeshTransport(params.songbankId, params.stageName, params.role);
    meshRef.current = mesh;
    setWebrtcTransport(mesh);

    const engine = new DualBridgeEngine({
      songbankId: params.songbankId,
      memberId: params.memberId,
      stageName: params.stageName,
      database: db,
      cloud,
      mesh,
      initialState: params.initialState ?? null,
      onStateChange: (next) => setLiveState(next),
      onPeersChange: (nextPeers, mode, bridge) => {
        setPeers(nextPeers);
        setTransportMode(mode);
        setIsBridgeNode(bridge);
      },
      onHydrated: () => setHydratedVersion((v) => v + 1),
      onTransferProgress: (progress) => setTransferProgress(progress),
    });

    engineRef.current = engine;
    cloud.connect();

    const handleOnline = () => cloud.connect();
    const handleOffline = () => cloud.close();
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      engine.destroy();
      cloud.close();
      mesh.closeAll();
      engineRef.current = null;
      meshRef.current = null;
      setWebrtcTransport(null);
    };
  }, [
    params.songbankId,
    params.realtimeTopic,
    params.memberId,
    params.stageName,
    params.role,
  ]);

  const broadcastLiveState = useCallback(
    async (
      patch: Partial<
        Pick<LiveRoomState, 'songId' | 'setlistId' | 'targetKey' | 'activeSectionId' | 'autoScrollSpeed'>
      >,
    ) => {
      if (!engineRef.current) {
        return null;
      }
      return engineRef.current.broadcastLiveState(patch);
    },
    [],
  );

  const disconnectMesh = useCallback(() => {
    meshRef.current?.closeAll();
  }, []);

  return {
    liveState,
    broadcastLiveState,
    peers,
    transportMode,
    isBridgeNode,
    webrtcTransport,
    hydratedVersion,
    transferProgress,
    disconnectMesh,
  };
}
