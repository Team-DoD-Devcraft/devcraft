import React from 'react';
import { AtomIcon, HexagonIcon } from 'lucide-react';
import type { Tech } from '../../types/arena';

type Size = 'sm' | 'md' | 'lg';

const box: Record<Size, string> = {
  sm: 'h-11 w-11 rounded-xl',
  md: 'h-14 w-14 rounded-2xl',
  lg: 'h-20 w-20 rounded-2xl'
};
const icon: Record<Size, string> = { sm: 'h-6 w-6', md: 'h-8 w-8', lg: 'h-11 w-11' };

export function TechMark({ tech, size = 'md' }: {tech: Tech;size?: Size;}) {
  if (tech === 'Node.js') {
    return (
      <span className={`relative grid shrink-0 place-items-center bg-node-50 text-node-600 ${box[size]}`} aria-label="Node.js">
        <HexagonIcon className={icon[size]} strokeWidth={1.75} aria-hidden="true" />
        <span className="absolute font-mono text-[10px] font-bold">JS</span>
      </span>);

  }
  return (
    <span className={`grid shrink-0 place-items-center bg-react-50 text-react-500 ${box[size]}`} aria-label="React">
      <AtomIcon className={icon[size]} strokeWidth={1.75} aria-hidden="true" />
    </span>);

}