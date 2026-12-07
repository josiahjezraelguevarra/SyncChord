import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  badge?: string;
  description?: string;
  disabled?: boolean;
}

export interface SelectFieldProps {
  id?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'inline';
  tone?: 'default' | 'accent';
  theme?: 'dark' | 'light';
  leadingIcon?: ReactNode;
  className?: string;
  menuMinWidth?: number;
}

interface MenuPosition {
  top: number;
  left: number;
  width: number;
  openUpward: boolean;
}

/**
 * Reusable accessible dropdown select rendered via portal so menus never clip inside modals.
 */
export function SelectField({
  id,
  value,
  options,
  onChange,
  placeholder = 'Select...',
  label,
  ariaLabel,
  disabled = false,
  size = 'md',
  tone = 'default',
  theme = 'dark',
  leadingIcon,
  className = '',
  menuMinWidth = 160,
}: SelectFieldProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const listboxId = `${selectId}-listbox`;

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const typeaheadRef = useRef('');
  const typeaheadTimerRef = useRef<number | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [menuPos, setMenuPos] = useState<MenuPosition>({
    top: 0,
    left: 0,
    width: menuMinWidth,
    openUpward: false,
  });

  const selectedIndex = useMemo(
    () => options.findIndex((opt) => opt.value === value),
    [options, value],
  );
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const findFirstEnabled = useCallback(() => {
    return options.findIndex((opt) => !opt.disabled);
  }, [options]);

  const findLastEnabled = useCallback(() => {
    for (let i = options.length - 1; i >= 0; i -= 1) {
      if (!options[i].disabled) return i;
    }
    return -1;
  }, [options]);

  const findNextEnabled = useCallback(
    (startIndex: number, delta: 1 | -1) => {
      if (options.length === 0) return -1;
      for (let step = 1; step <= options.length; step += 1) {
        const idx = (startIndex + step * delta + options.length) % options.length;
        if (!options[idx].disabled) return idx;
      }
      return -1;
    },
    [options],
  );

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === 'undefined') return;
    const rect = trigger.getBoundingClientRect();
    const viewportHeight = window.innerHeight || 0;
    const viewportWidth = window.innerWidth || 0;
    const estimatedMenuHeight = Math.min(248, Math.max(88, options.length * 44 + 12));
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward =
      viewportHeight > 0 && spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow;

    const maxAllowedWidth = viewportWidth > 16 ? viewportWidth - 16 : Math.max(rect.width, menuMinWidth);
    const width = Math.min(Math.max(rect.width, menuMinWidth), maxAllowedWidth);
    const maxLeft = viewportWidth > width + 8 ? viewportWidth - width - 8 : 8;
    const left = Math.max(8, Math.min(rect.left, maxLeft));
    const top = openUpward ? Math.max(8, rect.top - 6) : rect.bottom + 6;

    setMenuPos({ top, left, width, openUpward });
  }, [menuMinWidth, options.length]);

  const openMenu = useCallback(
    (preferredIndex?: number) => {
      if (disabled) return;
      const initialIdx =
        preferredIndex !== undefined && preferredIndex >= 0 && !options[preferredIndex]?.disabled
          ? preferredIndex
          : selectedIndex >= 0 && !options[selectedIndex]?.disabled
            ? selectedIndex
            : findFirstEnabled();
      setActiveIndex(initialIdx);
      updateMenuPosition();
      setIsOpen(true);
    },
    [disabled, findFirstEnabled, options, selectedIndex, updateMenuPosition],
  );

  const closeMenu = useCallback((returnFocus = false) => {
    setIsOpen(false);
    setActiveIndex(-1);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const commitSelection = useCallback(
    (index: number) => {
      const opt = options[index];
      if (!opt || opt.disabled) return;
      onChange(opt.value);
      closeMenu(true);
    },
    [closeMenu, onChange, options],
  );

  useLayoutEffect(() => {
    if (!isOpen) return;
    updateMenuPosition();
  }, [isOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      closeMenu(false);
    };

    const handleScroll = (event: Event) => {
      const target = event.target as Node | null;
      if (target && menuRef.current?.contains(target)) {
        return;
      }
      updateMenuPosition();
    };

    const handleResize = () => updateMenuPosition();

    document.addEventListener('mousedown', handleOutsideMouseDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [closeMenu, isOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isOpen || activeIndex < 0) return;
    const node = optionRefs.current[activeIndex];
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, isOpen]);

  useEffect(() => {
    return () => {
      if (typeaheadTimerRef.current !== null) {
        window.clearTimeout(typeaheadTimerRef.current);
      }
    };
  }, []);

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;

    if (!isOpen) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        openMenu(selectedIndex >= 0 ? selectedIndex : findFirstEnabled());
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        openMenu(selectedIndex >= 0 ? selectedIndex : findLastEnabled());
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeMenu(true);
      return;
    }

    if (e.key === 'Tab') {
      closeMenu(false);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const base = activeIndex >= 0 ? activeIndex : -1;
      setActiveIndex(findNextEnabled(base, 1));
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const base = activeIndex >= 0 ? activeIndex : 0;
      setActiveIndex(findNextEnabled(base, -1));
      return;
    }

    if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(findFirstEnabled());
      return;
    }

    if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(findLastEnabled());
      return;
    }

    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const targetIdx = activeIndex >= 0 ? activeIndex : selectedIndex;
      if (targetIdx >= 0) {
        commitSelection(targetIdx);
      } else {
        closeMenu(true);
      }
      return;
    }

    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const nextQuery = `${typeaheadRef.current}${e.key.toLowerCase()}`;
      typeaheadRef.current = nextQuery;
      if (typeaheadTimerRef.current !== null) {
        window.clearTimeout(typeaheadTimerRef.current);
      }
      typeaheadTimerRef.current = window.setTimeout(() => {
        typeaheadRef.current = '';
      }, 500);

      const matchedIndex = options.findIndex(
        (opt) => !opt.disabled && opt.label.toLowerCase().startsWith(nextQuery),
      );
      if (matchedIndex >= 0) {
        setActiveIndex(matchedIndex);
      }
    }
  }

  const isLight = theme === 'light';

  const sizeClasses =
    size === 'inline'
      ? 'min-h-[34px] gap-1.5 rounded-lg px-2 py-1 text-sm'
      : size === 'sm'
        ? 'min-h-[36px] gap-2 rounded-xl px-3 py-1.5 text-xs'
        : 'min-h-[42px] gap-2 rounded-xl px-3.5 py-2 text-sm';

  const surfaceClasses =
    size === 'inline'
      ? isLight
        ? 'border border-transparent bg-transparent hover:bg-zinc-200/70'
        : 'border border-transparent bg-transparent hover:bg-zinc-800/70'
      : isLight
        ? 'border border-zinc-300 bg-white hover:border-zinc-400 shadow-sm'
        : 'border border-zinc-700/90 bg-zinc-950 hover:border-zinc-600 shadow-sm';

  const toneClasses =
    tone === 'accent'
      ? isLight
        ? 'font-mono font-bold text-amber-700'
        : 'font-mono font-bold text-amber-300'
      : isLight
        ? 'font-medium text-zinc-900'
        : 'font-medium text-zinc-100';

  const activeDescendantId =
    isOpen && activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined;

  const menuPortal =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel || label || 'Options'}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              transform: menuPos.openUpward ? 'translateY(-100%)' : undefined,
            }}
            className={`z-[100] max-h-64 max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain rounded-xl border p-1 shadow-2xl backdrop-blur-md ${
              isLight
                ? 'border-zinc-200 bg-white/95 text-zinc-900'
                : 'border-zinc-700/90 bg-zinc-900/95 text-zinc-100'
            }`}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === activeIndex;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  id={`${listboxId}-option-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => {
                    if (!opt.disabled) setActiveIndex(idx);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    commitSelection(idx);
                  }}
                  className={`flex min-h-[40px] w-full touch-manipulation items-center justify-between gap-2 rounded-lg px-2.5 py-2.5 text-left text-xs transition sm:min-h-[36px] sm:py-2 ${
                    opt.disabled
                      ? 'cursor-not-allowed opacity-40'
                      : isSelected
                        ? isLight
                          ? 'bg-amber-500/15 font-semibold text-amber-800'
                          : 'bg-amber-500/15 font-semibold text-amber-300'
                        : isHighlighted
                          ? isLight
                            ? 'bg-zinc-100 text-zinc-950'
                            : 'bg-zinc-800 text-zinc-50'
                          : isLight
                            ? 'text-zinc-800 hover:bg-zinc-100'
                            : 'text-zinc-200 hover:bg-zinc-800/80'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate">{opt.label}</span>
                      {opt.badge && (
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                            isLight
                              ? 'bg-zinc-200/80 text-zinc-700'
                              : 'bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          {opt.badge}
                        </span>
                      )}
                    </div>
                    {opt.description && (
                      <p
                        className={`mt-0.5 truncate text-[11px] ${
                          isLight ? 'text-zinc-500' : 'text-zinc-400'
                        }`}
                      >
                        {opt.description}
                      </p>
                    )}
                  </div>
                  {isSelected && (
                    <Check
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isLight ? 'text-amber-700' : 'text-amber-400'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>,
          document.body,
        )
      : null;

  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={selectId}
          className={`mb-1 block text-[11px] font-semibold uppercase tracking-wider ${
            isLight ? 'text-zinc-600' : 'text-zinc-400'
          }`}
        >
          {label}
        </label>
      )}

      <button
        ref={triggerRef}
        id={selectId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        aria-activedescendant={activeDescendantId}
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          if (isOpen) {
            closeMenu(true);
          } else {
            openMenu();
          }
        }}
        onKeyDown={handleKeyDown}
        className={`flex w-full touch-manipulation items-center justify-between transition focus:outline-none focus-visible:border-amber-400 focus-visible:ring-2 focus-visible:ring-amber-400/40 disabled:cursor-not-allowed disabled:opacity-50 ${sizeClasses} ${surfaceClasses} ${toneClasses}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
          {leadingIcon && <span className="shrink-0">{leadingIcon}</span>}
          <span className="truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge && (
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                isLight ? 'bg-zinc-200/80 text-zinc-700' : 'bg-zinc-800 text-zinc-300'
              }`}
            >
              {selectedOption.badge}
            </span>
          )}
        </span>

        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          } ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}
        />
      </button>

      {menuPortal}
    </div>
  );
}
