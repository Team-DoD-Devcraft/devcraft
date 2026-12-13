import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightIcon } from 'lucide-react';

type Variant = 'primary' | 'outline' | 'neutral';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps {
  children: React.ReactNode;
  to?: string;
  onClick?: () => void;
  variant?: Variant;
  size?: Size;
  icon?: React.ReactNode;
  arrow?: boolean;
  fullWidth?: boolean;
  disabled?: boolean;
  className?: string;
}

const variants: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white shadow-[0_10px_24px_-10px_rgba(31,85,230,0.7)] hover:bg-brand-700',
  outline: 'border border-brand-200 bg-white text-brand-700 hover:border-brand-500 hover:bg-brand-50',
  neutral: 'border border-line bg-white text-ink hover:border-ink/25 hover:bg-canvas'
};

const sizes: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-xs',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-6 text-[15px]'
};

export function Button({
  children,
  to,
  onClick,
  variant = 'primary',
  size = 'md',
  icon,
  arrow = false,
  fullWidth = false,
  disabled = false,
  className = ''
}: ButtonProps) {
  const classes = `group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60 ${variants[variant]} ${sizes[size]} ${fullWidth ? 'w-full' : ''} ${className}`;

  const content =
  <>
      {icon}
      <span>{children}</span>
      {arrow &&
    <ArrowRightIcon
      className="h-4 w-4 transition-transform duration-150 ease-out group-hover:translate-x-0.5"
      aria-hidden="true" />

    }
    </>;


  if (to) {
    return (
      <Link to={to} className={classes} onClick={onClick}>
        {content}
      </Link>);

  }
  return (
    <button type="button" className={classes} onClick={onClick} disabled={disabled}>
      {content}
    </button>);

}