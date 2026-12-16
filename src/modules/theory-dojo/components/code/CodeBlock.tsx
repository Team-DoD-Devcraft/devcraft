import React, { Fragment, ReactNode, useState } from 'react';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { twMerge } from 'tailwind-merge';
import { tokenizeLine, TokenType } from '../../utils/highlightCode';

interface CodeBlockProps {
  code: string;
  label?: string;
  meta?: string;
  lineNumbers?: boolean;
  copyable?: boolean;
  activeLine?: number;
  renderBlank?: () => ReactNode;
  className?: string;
}

const tokenClass: Record<TokenType, string> = {
  keyword: 'text-code-keyword',
  string: 'text-code-string',
  comment: 'italic text-code-muted',
  tag: 'text-code-tag',
  attr: 'text-code-attr',
  fn: 'text-code-fn',
  number: 'text-code-number',
  punct: 'text-code-punct',
  plain: 'text-code-text',
  blank: '',
};

export function CodeBlock({
  code,
  label,
  meta,
  lineNumbers = false,
  copyable = false,
  activeLine,
  renderBlank,
  className,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const lines = code.split('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code.replace('__BLANK__', ''));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className={twMerge('overflow-hidden rounded-xl bg-code ring-1 ring-white/10', className)}>
      {(label || copyable || meta) && (
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <span aria-hidden className="flex gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
              <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
              <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            </span>
            {label && <span className="font-mono text-xs text-code-punct">{label}</span>}
          </div>
          <div className="flex items-center gap-3">
            {meta && <span className="text-xs text-code-punct">{meta}</span>}
            {copyable && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-code-punct transition-colors duration-150 hover:bg-white/10 hover:text-white"
              >
                {copied ? <CheckIcon className="h-3.5 w-3.5 text-code-string" /> : <CopyIcon className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            )}
          </div>
        </div>
      )}
      <pre className="overflow-x-auto py-4 font-mono text-[13px] leading-7 md:text-sm">
        <code className="block min-w-max">
          {lines.map((line, i) => (
            <span
              key={i}
              className={`flex border-l-2 pr-6 transition-colors duration-200 ${
                activeLine === i ? 'border-primary-400 bg-primary/15' : 'border-transparent'
              }`}
            >
              {lineNumbers && (
                <span aria-hidden className="w-10 shrink-0 select-none pr-3 text-right text-code-muted/70">
                  {i + 1}
                </span>
              )}
              <span className={lineNumbers ? 'pl-3' : 'pl-4'}>
                {tokenizeLine(line).map((token, j) =>
                  token.type === 'blank' ? (
                    <Fragment key={j}>{renderBlank?.()}</Fragment>
                  ) : (
                    <span key={j} className={tokenClass[token.type]}>
                      {token.text}
                    </span>
                  )
                )}
              </span>
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}
