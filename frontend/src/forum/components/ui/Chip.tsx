import { ButtonHTMLAttributes, ReactNode } from 'react';

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  children: ReactNode;
}

export default function Chip({ active = false, children, className = '', ...props }: ChipProps) {
  const look = active
    ? 'canopy-cta font-semibold'
    : 'border border-line bg-wash text-ink-2 hover:bg-wash-strong hover:text-ink';
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`min-h-11 rounded-pill px-4 py-2 text-body-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${look} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
