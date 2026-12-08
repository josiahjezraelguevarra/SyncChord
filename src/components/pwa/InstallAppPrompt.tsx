import { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone } from 'lucide-react';
import { usePwaInstall } from '../../hooks/usePwaInstall';
import { ModalSheet } from '../ui/ModalSheet';

interface InstallAppPromptProps {
  variant?: 'pill' | 'button';
}

/**
 * Plain-language app installer button supporting 1-tap Android/Desktop install
 * and a guided Add-to-Home-Screen sheet on iPhone & iPad Safari.
 */
export function InstallAppPrompt({ variant = 'pill' }: InstallAppPromptProps) {
  const { canPromptNative, isIosGuideNeeded, isInstalled, promptInstall } = usePwaInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isInstalled || (!canPromptNative && !isIosGuideNeeded)) {
    return null;
  }

  async function handleClick() {
    if (canPromptNative) {
      await promptInstall();
      return;
    }
    if (isIosGuideNeeded) {
      setShowIosGuide(true);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={
          variant === 'button'
            ? 'inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-5 text-sm font-semibold text-amber-200 transition hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 sm:w-auto'
            : 'inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400'
        }
      >
        <Download className="h-3.5 w-3.5 text-amber-400" />
        Install App
      </button>

      <ModalSheet
        isOpen={showIosGuide}
        onClose={() => setShowIosGuide(false)}
        title="Install SyncChord on iPhone / iPad"
        subtitle="Runs full-screen from your Home Screen and protects offline charts."
        icon={<Smartphone className="h-5 w-5 text-amber-400" />}
        maxWidth="sm"
      >
        <ol className="space-y-3 text-xs leading-relaxed text-zinc-300">
          <li className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/20 font-mono text-xs font-bold text-amber-300">
              1
            </span>
            <div>
              <p className="font-semibold text-zinc-100">Tap the Share button in Safari</p>
              <p className="mt-0.5 flex items-center gap-1 text-zinc-400">
                Look for the <Share className="inline h-3.5 w-3.5 text-sky-400" /> icon in your
                browser toolbar.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/20 font-mono text-xs font-bold text-amber-300">
              2
            </span>
            <div>
              <p className="font-semibold text-zinc-100">Choose Add to Home Screen</p>
              <p className="mt-0.5 flex items-center gap-1 text-zinc-400">
                Scroll down and tap{' '}
                <PlusSquare className="inline h-3.5 w-3.5 text-zinc-200" /> Add to Home Screen.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/20 font-mono text-xs font-bold text-amber-300">
              3
            </span>
            <div>
              <p className="font-semibold text-zinc-100">Tap Add, then open SyncChord</p>
              <p className="mt-0.5 text-zinc-400">
                Open from your Home Screen icon so offline charts stay saved reliably.
              </p>
            </div>
          </li>
        </ol>

        <button
          type="button"
          onClick={() => setShowIosGuide(false)}
          className="mt-4 min-h-[44px] w-full rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400"
        >
          Got It
        </button>
      </ModalSheet>
    </>
  );
}
