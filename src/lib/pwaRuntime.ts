import { registerSW } from 'virtual:pwa-register';

export interface PwaRuntimeState {
  needRefresh: boolean;
  offlineReady: boolean;
}

type PwaListener = (state: PwaRuntimeState) => void;

let runtimeState: PwaRuntimeState = {
  needRefresh: false,
  offlineReady: false,
};
let updateServiceWorkerFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let initialized = false;
const listeners = new Set<PwaListener>();

function emitState() {
  for (const listener of listeners) {
    listener(runtimeState);
  }
}

export function initPwaRuntime(): void {
  if (initialized || typeof window === 'undefined') {
    return;
  }
  initialized = true;

  updateServiceWorkerFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      runtimeState = { ...runtimeState, needRefresh: true };
      emitState();
    },
    onOfflineReady() {
      runtimeState = { ...runtimeState, offlineReady: true };
      emitState();
    },
  });
}

export function subscribePwaState(listener: PwaListener): () => void {
  listeners.add(listener);
  listener(runtimeState);
  return () => {
    listeners.delete(listener);
  };
}

export async function applyPwaUpdate(): Promise<void> {
  if (updateServiceWorkerFn) {
    await updateServiceWorkerFn(true);
  }
}

export function dismissPwaUpdate(): void {
  runtimeState = { ...runtimeState, needRefresh: false, offlineReady: false };
  emitState();
}
