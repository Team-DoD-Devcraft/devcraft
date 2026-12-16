import React from 'react';

type Size = 'sm' | 'md' | 'xl';

const sizes: Record<Size, string> = {
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  xl: 'h-24 w-24 text-3xl'
};

const tints = [
'bg-brand-100 text-brand-700',
'bg-react-50 text-react-500',
'bg-ok-100 text-ok-700',
'bg-warn-100 text-warn-700',
'bg-bad-100 text-bad-700'];


export function Avatar({ name, size = 'md', highlight = false }: {name: string;size?: Size;highlight?: boolean;}) {
  const initials = name.
  replace(/\(.*\)/, '').
  trim().
  split(/\s+/).
  map((p) => p[0]).
  slice(0, 2).
  join('').
  toUpperCase();
  const tint = highlight ? 'bg-brand-600 text-white' : tints[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % tints.length];
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full font-bold ${sizes[size]} ${tint}`}>
      {initials}
    </span>);

}