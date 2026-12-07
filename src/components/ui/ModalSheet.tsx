import { useEffect, useId, type ReactNode } from 'react';
import { X } from 'lucide-react';

export interface ModalSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | '2xl';
  children: ReactNode;
  footer?: ReactNode;
  closeLabel?: string;
}

const MAX_WIDTH_CLASS: Record<NonNullable<ModalSheetProps['maxWidth']>, string> = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  '2xl': 'sm:max-w-2xl',
};

/**
 * Responsive dialog that docks as a thumb-friendly bottom sheet on mobile
 * screens and centers cleanly on desktop viewports.
 */
export function ModalSheet({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  maxWidth = 'md',
  children,
  footer,
  closeLabel = 'Close modal',
}: ModalSheetProps) {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="animate-sc-fade fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`animate-sc-sheet flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-zinc-800 bg-zinc-900 shadow-2xl ring-1 ring-white/5 sm:max-h-[85dvh] sm:rounded-2xl ${MAX_WIDTH_CLASS[maxWidth]}`}
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-zinc-700" />
        </div>

        {/* Sticky Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-zinc-800 px-5 py-3.5 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-start gap-2.5">
            {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
            <div className="min-w-0">
              <h2 id={titleId} className="text-base font-semibold leading-snug text-zinc-50 sm:text-lg">
                {title}
              </h2>
              {subtitle && <p className="mt-0.5 text-xs text-zinc-400">{subtitle}</p>}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className={`flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 sm:py-5 ${footer ? '' : 'safe-pb sm:pb-6'}`}>
          {children}
        </div>

        {/* Optional Sticky Footer */}
        {footer && (
          <div className="safe-pb shrink-0 border-t border-zinc-800 bg-zinc-900/95 px-5 py-3.5 sm:px-6 sm:py-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
