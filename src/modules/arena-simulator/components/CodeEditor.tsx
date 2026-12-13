import { lazy, Suspense } from 'react';

const MonacoInput = lazy(() => import('./MonacoInput'));
import { ExternalLinkIcon, FileCodeIcon, RotateCcwIcon } from 'lucide-react';


interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  onReset: () => void;
  fileName: string;
  language: string;
  dirty: boolean;
  readOnly: boolean;
}

export function CodeEditor({ value, onChange, onReset, fileName, language, dirty, readOnly }: CodeEditorProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-1 pb-3">
        <span className="inline-flex items-center gap-2 rounded-lg bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700">
          <FileCodeIcon className="h-4 w-4" aria-hidden="true" />
          {fileName}
          {dirty && <span className="h-1.5 w-1.5 rounded-full bg-warn-500" aria-label="Modified" />}
        </span>
        <span className="hidden text-sm text-muted sm:inline">{language}</span>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={onReset}
            disabled={!dirty || readOnly}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted transition-colors duration-150 hover:bg-canvas hover:text-ink disabled:opacity-40">

            <RotateCcwIcon className="h-4 w-4" aria-hidden="true" />
            Reset
          </button>
          <span className="grid h-9 w-9 place-items-center text-muted" aria-hidden="true">
            <ExternalLinkIcon className="h-4 w-4" />
          </span>
        </div>
      </div>

      <div className="relative flex min-h-[420px] flex-1 overflow-hidden rounded-xl bg-navy-950 ring-1 ring-navy-700">
        <div className="absolute inset-0">
          <Suspense fallback={
            <textarea
              aria-label={'Code editor for ' + fileName}
              className="h-full w-full resize-none bg-navy-950 p-4 font-mono text-sm leading-[26px] text-syntax-base"
              value={value} onChange={event => onChange(event.target.value)}
              readOnly={readOnly} wrap="off" spellCheck={false}
            />
          }>
            <MonacoInput value={value} onChange={onChange} readOnly={readOnly} fileName={fileName} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
