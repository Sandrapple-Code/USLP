import React, { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';

export const OFFICIAL_MAHE_FULL_LOGO = '/assets/aistudio/image_b07a254b.png';
export const OFFICIAL_MAHE_CREST_LOGO = '/assets/aistudio/image_2910e287.png';

export function MitLogo({ collapsed = false }: { collapsed?: boolean }) {
  const { customLogoUrl } = useAcademic();

  const src = customLogoUrl
    ? customLogoUrl
    : collapsed
    ? OFFICIAL_MAHE_CREST_LOGO
    : OFFICIAL_MAHE_FULL_LOGO;

  return (
    <div className="flex items-center min-w-0">
      <img
        src={src}
        alt="Manipal Academy of Higher Education — MIT Manipal"
        referrerPolicy="no-referrer"
        className={
          collapsed
            ? 'h-10 w-10 object-contain shrink-0 mix-blend-multiply'
            : 'h-10 sm:h-12 max-w-[168px] sm:max-w-[208px] w-auto object-contain shrink-0 mix-blend-multiply'
        }
      />
    </div>
  );
}

export function Card({
  children,
  className = '',
  interactive = false,
}: {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
}) {
  return (
    <div className={`mit-card ${interactive ? 'mit-card-hover' : ''} ${className}`}>
      {children}
    </div>
  );
}

export function PageHeader({
  kicker,
  title,
  subtitle,
  actions,
}: {
  kicker?: string;
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between pb-5 border-b border-[#E8DFCF]">
      <div className="min-w-0">
        {kicker && (
          <div className="text-xs font-semibold text-[#A85314] tracking-wide mb-1">
            {kicker}
          </div>
        )}
        <h1 className="text-[22px] sm:text-[26px] font-bold tracking-tight text-[#2B2B2B] leading-tight">
          {title}
        </h1>
        <p className="mt-1 text-sm text-[#6B6358] max-w-2xl leading-relaxed">{subtitle}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  subtext,
  icon,
  status,
  progress,
  progressColor = '#E78733',
  ring,
  action,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: React.ReactNode;
  status?: React.ReactNode;
  progress?: number;
  progressColor?: string;
  ring?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <Card interactive className="p-5 flex flex-col justify-between gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-xl bg-[#F7F1E7] border border-[#E8DFCF] text-[#C96B25] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              {icon}
            </span>
            <p className="text-xs font-semibold text-[#6B6358] truncate">{label}</p>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <p className="font-[Montserrat] text-[26px] font-bold text-[#2B2B2B] tabular-nums leading-none">
              {value}
            </p>
            {subtext && (
              <span className="text-xs text-[#6B6358] tabular-nums truncate">{subtext}</span>
            )}
          </div>
        </div>
        {ring && <div className="shrink-0">{ring}</div>}
      </div>

      <div className="space-y-2.5">
        {progress !== undefined && (
          <div className="h-1.5 w-full rounded-full bg-[#EFE6D8] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.max(0, progress))}%`,
                backgroundColor: progressColor,
              }}
            />
          </div>
        )}
        {(status || action) && (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="min-w-0">{status}</div>
            {action && <div className="shrink-0">{action}</div>}
          </div>
        )}
      </div>
    </Card>
  );
}

export function SectionHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
      <div className="min-w-0">
        <h2 className="text-[15px] font-bold text-[#2B2B2B] leading-snug">{title}</h2>
        {subtitle && <p className="text-xs text-[#6B6358] mt-0.5">{subtitle}</p>}
      </div>
      {right && <div className="shrink-0 flex items-center gap-3">{right}</div>}
    </div>
  );
}

export function ChartLegend({
  items,
}: {
  items: Array<{ label: string; color: string; dashed?: boolean }>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3.5 text-xs text-[#6B6358]">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span
            className="inline-block w-2.5 h-2.5 rounded-[3px] shrink-0"
            style={
              item.dashed
                ? { border: `1.5px dashed ${item.color}`, backgroundColor: 'transparent' }
                : { backgroundColor: item.color }
            }
            aria-hidden="true"
          />
          <span>{item.label}</span>
        </span>
      ))}
    </div>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  variant = 'primary',
  className = '',
  children,
  type = 'button',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
}) {
  const base =
    'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-[13px] font-semibold whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

  const styles: Record<ButtonVariant, string> = {
    primary:
      'bg-[#B95A16] text-[#FFFCF7] hover:bg-[#9E4A10] active:bg-[#893E0C] shadow-[0_1px_2px_rgba(43,43,43,0.14),inset_0_1px_0_rgba(255,255,255,0.14)]',
    secondary:
      'bg-[#FFFCF7] text-[#2B2B2B] border border-[#DDD1BE] hover:bg-[#F5EDE1] hover:border-[#CBB89E] shadow-[0_1px_2px_rgba(43,43,43,0.03)]',
    ghost: 'bg-transparent text-[#6B6358] hover:text-[#2B2B2B] hover:bg-[#EFE6D8]/70',
    danger: 'bg-[#C0453A] text-[#FFFCF7] hover:bg-[#A6382E]',
  };

  return (
    <button type={type} className={`${base} ${styles[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function StatusText({
  tone,
  label,
}: {
  tone: 'success' | 'warning' | 'error' | 'neutral';
  label: string;
}) {
  const colorMap = {
    success: 'text-[#2B6B41]',
    warning: 'text-[#8C6112]',
    error: 'text-[#A6352B]',
    neutral: 'text-[#6B6358]',
  };
  const iconMap = {
    success: <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#3E8E5A]" aria-hidden="true" />,
    warning: <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#D9A441]" aria-hidden="true" />,
    error: <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#C0453A]" aria-hidden="true" />,
    neutral: <Info className="w-3.5 h-3.5 shrink-0 text-[#6B6358]" aria-hidden="true" />,
  };

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${colorMap[tone]}`}>
      {iconMap[tone]}
      <span>{label}</span>
    </span>
  );
}

export function ProgressRing({
  percentage,
  size = 84,
  strokeWidth = 7,
  color = '#E78733',
  label,
  sublabel,
}: {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  label: string;
  sublabel?: string;
}) {
  const clamped = Math.min(100, Math.max(0, percentage));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center justify-center shrink-0">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`${label} ${clamped}%`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#EFE6D8"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-300"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-[Montserrat] text-sm font-bold text-[#2B2B2B] tabular-nums">
            {label}
          </span>
          {sublabel && <span className="text-[10px] font-medium text-[#6B6358]">{sublabel}</span>}
        </div>
      </div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#221D18]/50 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} max-h-[88vh] flex flex-col bg-[#FFFCF7] border border-[#E8DFCF] rounded-2xl shadow-[0_24px_56px_-12px_rgba(34,29,24,0.28)] overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#E8DFCF] bg-[#FDF9F2]">
          <div className="min-w-0">
            <h2 id="modal-title" className="text-[17px] font-bold text-[#2B2B2B]">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#6B6358]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-[#6B6358] hover:text-[#2B2B2B] hover:bg-[#EFE6D8] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function InputField({
  label,
  id,
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; id: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-semibold text-[#2B2B2B]">
        {label}
      </label>
      <input
        id={id}
        className={`min-h-[44px] w-full rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] px-3.5 text-sm text-[#2B2B2B] placeholder:text-[#6B6358]/75 focus:border-[#E78733] transition-colors ${className}`}
        {...props}
      />
    </div>
  );
}

export function SelectField({
  label,
  id,
  children,
  className = '',
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; id: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-semibold text-[#2B2B2B]">
        {label}
      </label>
      <select
        id={id}
        className={`min-h-[44px] w-full rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] px-3.5 text-sm text-[#2B2B2B] focus:border-[#E78733] transition-colors ${className}`}
        {...props}
      >
        {children}
      </select>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center flex flex-col items-center justify-center">
      <p className="font-[Montserrat] font-semibold text-base text-[#2B2B2B]">{title}</p>
      <p className="mt-1.5 text-sm text-[#6B6358] max-w-md">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ToastBanner() {
  const { toast, dismissToast } = useAcademic();
  if (!toast) return null;

  const toneIcon =
    toast.tone === 'error' ? (
      <AlertCircle className="w-4 h-4 text-[#C0453A] shrink-0" />
    ) : toast.tone === 'warning' ? (
      <AlertCircle className="w-4 h-4 text-[#D9A441] shrink-0" />
    ) : toast.tone === 'success' ? (
      <CheckCircle2 className="w-4 h-4 text-[#3E8E5A] shrink-0" />
    ) : (
      <Info className="w-4 h-4 text-[#C96B25] shrink-0" />
    );

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 max-w-md bg-[#FFFCF7] border border-[#DDD1BE] rounded-2xl shadow-[0_18px_36px_-10px_rgba(43,43,43,0.22)] px-4 py-3 flex items-center gap-3"
    >
      {toneIcon}
      <p className="text-sm font-medium text-[#2B2B2B]">{toast.message}</p>
      <button
        type="button"
        onClick={dismissToast}
        aria-label="Dismiss notification"
        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#6B6358] hover:text-[#2B2B2B] hover:bg-[#F2E9DB] cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
