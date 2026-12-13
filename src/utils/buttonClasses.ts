import { twMerge } from 'tailwind-merge';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

const base =
  'group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-[transform,background-color,border-color,color,box-shadow] duration-150 ease-snappy active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50';

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-white shadow-[0_8px_20px_-10px_rgba(37,99,235,0.7)] hover:-translate-y-px hover:bg-primary-600 hover:shadow-[0_12px_24px_-10px_rgba(37,99,235,0.75)]',
  secondary:
    'border border-line bg-white text-ink hover:-translate-y-px hover:border-primary/40 hover:text-primary hover:shadow-[0_8px_20px_-14px_rgba(15,23,42,0.35)]',
  ghost: 'text-primary hover:bg-primary-50',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-6 text-[15px]',
};

export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className?: string
) {
  return twMerge(base, variants[variant], sizes[size], className);
}
