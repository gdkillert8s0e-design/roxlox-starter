import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CaretDownIcon, CheckIcon } from '@phosphor-icons/react';
import { THEME_OPTIONS } from '../lib/data';
import type { AppThemeId } from '../lib/types';
import { MOTION_TRANSITIONS } from './LiquidGlass';

interface ThemeSwitcherProps {
  value: AppThemeId;
  onChange: (theme: AppThemeId) => void;
}

export function ThemeSwitcher({ value, onChange }: ThemeSwitcherProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const current = THEME_OPTIONS.find((t) => t.id === value) ?? THEME_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="ui-button inline-flex min-h-[34px] items-center gap-2 rounded-[10px] px-3 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-focus)]"
      >
        <span
          aria-hidden="true"
          className="h-3.5 w-3.5 rounded-full"
          style={{
            background: `linear-gradient(135deg, ${current.canvas} 50%, ${current.accent} 50%)`,
            boxShadow: 'inset 0 0 0 1px var(--c-divider-strong)',
          }}
        />
        <span>{current.label}</span>
        <CaretDownIcon
          size={13}
          weight="bold"
          className={`text-[var(--c-text-muted)] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          style={{ transitionTimingFunction: 'var(--ease-out)' }}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            aria-label="Выбор темы"
            initial={{ opacity: 0, y: -4, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -3, scale: 0.96 }}
            transition={MOTION_TRANSITIONS.popover}
            style={{ transformOrigin: 'top right' }}
            className="ui-popover absolute right-0 top-[calc(100%+6px)] z-40 w-[224px] rounded-[12px] p-1"
          >
            {THEME_OPTIONS.map((theme) => {
              const active = theme.id === value;
              return (
                <button
                  key={theme.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    onChange(theme.id);
                    setOpen(false);
                  }}
                  className={`ui-press flex w-full items-center justify-between gap-2.5 rounded-[8px] px-2.5 py-2 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-focus)] ${
                    active
                      ? 'bg-[var(--c-surface-hover)] text-[var(--c-text)]'
                      : 'text-[var(--c-text-secondary)] hover:bg-[var(--c-surface-muted)] hover:text-[var(--c-text)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 rounded-full"
                      style={{
                        background: `linear-gradient(135deg, ${theme.canvas} 50%, ${theme.accent} 50%)`,
                        boxShadow: 'inset 0 0 0 1px var(--c-divider-strong)',
                      }}
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium leading-tight">{theme.label}</div>
                      <div className="text-[11px] text-[var(--c-text-muted)] truncate">
                        {theme.note}
                      </div>
                    </div>
                  </div>
                  {active && (
                    <CheckIcon size={14} weight="bold" className="shrink-0 text-[var(--c-text)]" />
                  )}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
