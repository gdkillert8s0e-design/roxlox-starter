import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { motion } from 'framer-motion';

/**
 * Motion constants calibrated to aiforui.dev/skills (emil-design-eng / animate):
 * - All UI transitions settle under 220ms
 * - Custom ease-out deceleration curve [0.23, 1, 0.32, 1] (never ease-in on entrances)
 * - Compositor-only transform + opacity animations
 */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;

export const MOTION_TRANSITIONS = {
  panelEnter: { duration: 0.18, ease: EASE_OUT },
  panelExit: { duration: 0.1, ease: EASE_OUT },
  popover: { duration: 0.16, ease: EASE_OUT },
  toast: { duration: 0.22, ease: EASE_OUT },
  morph: { duration: 0.14, ease: EASE_OUT },
  lens: { type: 'spring' as const, stiffness: 520, damping: 38, mass: 0.65 },
  toggle: { type: 'spring' as const, stiffness: 580, damping: 38, mass: 0.58 },
};

interface GlassSurfaceProps {
  children: ReactNode;
  className?: string;
}

export function GlassSurface({ children, className = '' }: GlassSurfaceProps) {
  return <div className={`ui-surface ${className}`}>{children}</div>;
}

interface GlassButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'glass' | 'primary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
}

export function GlassButton({
  variant = 'glass',
  size = 'md',
  className = '',
  disabled,
  children,
  type = 'button',
  ...props
}: GlassButtonProps) {
  const sizeClass =
    size === 'sm'
      ? 'min-h-[34px] px-3 py-1.5 text-[13px] rounded-[8px]'
      : size === 'lg'
        ? 'min-h-[44px] px-6 py-2.5 text-[14.5px] rounded-[10px]'
        : 'min-h-[38px] px-4 py-2 text-[13.5px] rounded-[9px]';

  const variantClass =
    variant === 'primary'
      ? 'ui-primary font-semibold'
      : variant === 'ghost'
        ? 'ui-ghost font-medium'
        : 'ui-button font-medium';

  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--c-bg)] disabled:opacity-45 disabled:pointer-events-none ${sizeClass} ${variantClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export interface LensTabOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

interface GlassLensTabsProps<T extends string> {
  options: LensTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  ariaLabel: string;
  compact?: boolean;
  fullWidth?: boolean;
}

export function GlassLensTabs<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  ariaLabel,
  compact = false,
  fullWidth = false,
}: GlassLensTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`ui-track inline-flex items-center gap-0.5 rounded-[10px] p-[3px] ${fullWidth ? 'w-full' : ''}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`ui-press relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-[7px] font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-focus)] ${
              fullWidth ? 'flex-1' : ''
            } ${compact ? 'min-h-[30px] px-2.5 py-1 text-[13px]' : 'min-h-[34px] px-3.5 py-1.5 text-[13.5px]'} ${
              active
                ? 'text-[var(--c-text)]'
                : 'text-[var(--c-text-secondary)] hover:text-[var(--c-text)]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={MOTION_TRANSITIONS.lens}
                className="ui-lens absolute inset-0 rounded-[7px]"
              />
            )}
            <span className="relative z-10">{opt.label}</span>
            {typeof opt.count === 'number' && opt.count > 0 && (
              <span
                className={`relative z-10 font-mono text-[11.5px] tabular-nums ${
                  active ? 'text-[var(--c-text-secondary)]' : 'text-[var(--c-text-muted)]'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface GlassSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
}

export function GlassSwitch({ checked, onChange, label, description }: GlassSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group flex w-full items-center justify-between gap-4 py-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-focus)] rounded-lg"
    >
      <div className="min-w-0">
        <div className="text-[13.5px] font-medium text-[var(--c-text)]">{label}</div>
        {description && (
          <div className="mt-0.5 text-[12px] leading-snug text-[var(--c-text-secondary)]">
            {description}
          </div>
        )}
      </div>
      <span
        className="relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-150"
        style={{
          backgroundColor: checked ? 'var(--c-accent)' : 'var(--c-switch-off)',
        }}
      >
        {/* Compositor-only transform X (no flex/margin reflow) */}
        <motion.span
          initial={false}
          animate={{ x: checked ? 16 : 0 }}
          transition={MOTION_TRANSITIONS.toggle}
          className="h-[18px] w-[18px] rounded-full"
          style={{
            backgroundColor: checked ? 'var(--c-accent-fg)' : 'var(--c-switch-knob)',
            boxShadow: '0 1px 2px rgba(0,0,0,0.16)',
          }}
        />
      </span>
    </button>
  );
}

interface GlassSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  label: string;
  unit?: string;
  onChange: (value: number) => void;
}

export function GlassSlider({
  value,
  min,
  max,
  step = 1,
  label,
  unit = '',
  onChange,
}: GlassSliderProps) {
  const ratio = Math.max(0, Math.min(1, (value - min) / (max - min)));

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-[13px] font-medium text-[var(--c-text)]">{label}</span>
        <span className="font-mono text-[13px] font-medium text-[var(--c-text)] tabular-nums">
          {value}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>
      <div className="relative flex h-7 items-center">
        <div className="ui-track h-[5px] w-full overflow-hidden rounded-full">
          {/* Compositor-only scaleX from left */}
          <div
            className="h-full w-full origin-left rounded-full transition-transform duration-150"
            style={{
              transform: `scaleX(${ratio})`,
              backgroundColor: 'var(--c-accent)',
              transitionTimingFunction: 'var(--ease-out)',
            }}
          />
        </div>
        {/* Knob translated cleanly along track width via compositor-only transform */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-[7.5px] top-1/2 -translate-y-1/2"
        >
          <div
            className="w-full transition-transform duration-150"
            style={{
              transform: `translate3d(${ratio * 100}%, 0, 0)`,
              transitionTimingFunction: 'var(--ease-out)',
            }}
          >
            <span
              className="block h-[15px] w-[15px] -ml-[7.5px] rounded-full"
              style={{
                backgroundColor: 'var(--c-surface)',
                boxShadow: '0 0 0 1.5px var(--c-accent), 0 1px 3px rgba(0,0,0,0.18)',
              }}
            />
          </div>
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={label}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
    </div>
  );
}
