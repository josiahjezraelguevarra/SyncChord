import { useEffect, type RefObject } from 'react';

/**
 * Smoothly scrolls `containerRef` using requestAnimationFrame when `speed > 0`.
 * Automatically notifies `onPauseByUser` when the musician touches or wheels the chart.
 */
export function useAutoScroll(
  containerRef: RefObject<HTMLElement | null>,
  speed: number,
  onPauseByUser?: () => void,
): void {
  useEffect(() => {
    const el = containerRef.current;
    if (!el || speed <= 0) {
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let fractional = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      // Scale speed 1..5 to ~14..70 px/sec
      const pxPerSec = speed * 14;
      fractional += pxPerSec * dt;
      if (fractional >= 1) {
        const step = Math.floor(fractional);
        el.scrollTop += step;
        fractional -= step;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const handleUserInteract = () => {
      onPauseByUser?.();
    };

    rafId = window.requestAnimationFrame(tick);
    el.addEventListener('wheel', handleUserInteract, { passive: true });
    el.addEventListener('touchstart', handleUserInteract, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('wheel', handleUserInteract);
      el.removeEventListener('touchstart', handleUserInteract);
    };
  }, [containerRef, speed, onPauseByUser]);
}
