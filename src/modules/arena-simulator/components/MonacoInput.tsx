/// <reference types="vite/client" />
import { useEffect, useRef } from 'react';
import { editor } from 'monaco-editor/editor/editor.api';
import 'monaco-editor/languages/definitions/javascript/register';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';

interface Props {
  value: string;
  onChange: (code: string) => void;
  readOnly: boolean;
  fileName: string;
}

export default function MonacoInput({ value, onChange, readOnly, fileName }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<editor.IStandaloneCodeEditor | null>(null);
  const latest = useRef({ value, onChange, readOnly });
  latest.current = { value, onChange, readOnly };

  useEffect(() => {
    if (!host.current) return;
    const previousEnvironment = globalThis.MonacoEnvironment;
    globalThis.MonacoEnvironment = { ...previousEnvironment, getWorker: () => new EditorWorker() };
    editor.defineTheme('devcraft-arena', {
      base: 'vs-dark', inherit: true, rules: [],
      colors: { 'editor.background': '#070d1c', 'editorLineNumber.foreground': '#687184' }
    });
    const input = editor.create(host.current, {
      value: latest.current.value, language: 'javascript', theme: 'devcraft-arena',
      ariaLabel: 'Code editor for ' + fileName, readOnly: latest.current.readOnly,
      minimap: { enabled: false }, fontSize: 14, lineHeight: 26,
      fontFamily: 'JetBrains Mono, monospace', tabSize: 2, padding: { top: 16 },
      scrollBeyondLastLine: false, automaticLayout: true
    });
    instance.current = input;
    const listener = input.onDidChangeModelContent(() => latest.current.onChange(input.getValue()));
    return () => {
      listener.dispose();
      input.dispose();
      instance.current = null;
      globalThis.MonacoEnvironment = previousEnvironment;
    };
  }, [fileName]);

  useEffect(() => {
    const input = instance.current;
    if (input && input.getValue() !== value) input.setValue(value);
    input?.updateOptions({ readOnly });
  }, [value, readOnly]);

  return <div ref={host} className="h-full w-full" />;
}
