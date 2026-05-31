import 'monaco-editor/esm/vs/basic-languages/css/css.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/html/html.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/markdown/markdown.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/typescript/typescript.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/yaml/yaml.contribution.js';
import 'monaco-editor/min/vs/editor/editor.main.css';

import * as monaco from 'monaco-editor/esm/vs/editor/edcore.main';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    MonacoEnvironment?: monaco.Environment;
  }
}

window.MonacoEnvironment = {
  getWorker() {
    return new editorWorker();
  },
};

type MonacoEditorProps = {
  path: string;
  value: string;
  onChange: (value: string) => void;
};

type MonacoDiffEditorProps = {
  originalPath: string;
  modifiedPath: string;
  original: string;
  modified: string;
  title: string;
  reviewLabel: string;
  reviewState: 'ok' | 'warn' | 'bad' | 'info';
  note: string;
};

const baseEditorOptions = {
  automaticLayout: true,
  fontSize: 13,
  lineHeight: 20,
  minimap: { enabled: false },
  renderLineHighlight: 'line',
  scrollBeyondLastLine: false,
  wordWrap: 'on',
} as const satisfies monaco.editor.IStandaloneEditorConstructionOptions;

export function MonacoTextEditor({ path, value, onChange }: MonacoEditorProps) {
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const modelRef = useRef<monaco.editor.ITextModel | null>(null);
  const changeHandlerRef = useRef<monaco.IDisposable | null>(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!nodeRef.current) return;

    const editor = monaco.editor.create(nodeRef.current, {
      ...baseEditorOptions,
      theme: 'vs-dark',
    });
    editorRef.current = editor;

    return () => {
      changeHandlerRef.current?.dispose();
      editor.setModel(null);
      modelRef.current?.dispose();
      editor.dispose();
      editorRef.current = null;
      modelRef.current = null;
    };
  }, []);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    changeHandlerRef.current?.dispose();
    editor.setModel(null);
    modelRef.current?.dispose();

    const model = monaco.editor.createModel(
      value,
      getLanguage(path),
      monaco.Uri.parse(`skill://draft/${path}`)
    );
    modelRef.current = model;
    editor.setModel(model);
    changeHandlerRef.current = model.onDidChangeContent(() =>
      onChangeRef.current(model.getValue())
    );
  }, [path, value]);

  useEffect(() => {
    const model = modelRef.current;
    if (model && model.getValue() !== value) {
      model.pushEditOperations([], [{ range: model.getFullModelRange(), text: value }], () => null);
    }
  }, [value]);

  return <div className="monaco-host" ref={nodeRef} />;
}

export function MonacoDiffEditor({
  originalPath,
  modifiedPath,
  original,
  modified,
  title,
  reviewLabel,
  reviewState,
  note,
}: MonacoDiffEditorProps) {
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneDiffEditor | null>(null);
  const originalModelRef = useRef<monaco.editor.ITextModel | null>(null);
  const modifiedModelRef = useRef<monaco.editor.ITextModel | null>(null);

  useEffect(() => {
    if (!nodeRef.current) return;

    const editor = monaco.editor.createDiffEditor(nodeRef.current, {
      ...baseEditorOptions,
      enableSplitViewResizing: true,
      originalEditable: false,
      readOnly: true,
      renderSideBySide: true,
      theme: 'vs-dark',
    });
    editorRef.current = editor;

    return () => {
      editor.setModel(null);
      originalModelRef.current?.dispose();
      modifiedModelRef.current?.dispose();
      editor.dispose();
      editorRef.current = null;
      originalModelRef.current = null;
      modifiedModelRef.current = null;
    };
  }, []);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    editor.setModel(null);
    originalModelRef.current?.dispose();
    modifiedModelRef.current?.dispose();

    const language = getLanguage(modifiedPath);
    const originalModel = monaco.editor.createModel(
      original,
      language,
      monaco.Uri.parse(`skill://published/${originalPath}`)
    );
    const modifiedModel = monaco.editor.createModel(
      modified,
      language,
      monaco.Uri.parse(`skill://draft/${modifiedPath}`)
    );
    originalModelRef.current = originalModel;
    modifiedModelRef.current = modifiedModel;
    editor.setModel({ original: originalModel, modified: modifiedModel });
  }, [modified, modifiedPath, original, originalPath]);

  return (
    <div className="monaco-diff-shell">
      <div className="monaco-diff-head">
        <strong>{title}</strong>
        <span className={`monaco-diff-state ${reviewState}`}>{reviewLabel}</span>
      </div>
      <div className="monaco-diff-note">{note}</div>
      <div className="monaco-host" ref={nodeRef} />
    </div>
  );
}

function getLanguage(path: string) {
  if (path.endsWith('.md')) return 'markdown';
  if (path.endsWith('.json')) return 'json';
  if (path.endsWith('.ts') || path.endsWith('.tsx')) return 'typescript';
  if (path.endsWith('.js') || path.endsWith('.jsx')) return 'javascript';
  if (path.endsWith('.css')) return 'css';
  if (path.endsWith('.html')) return 'html';
  if (path.endsWith('.yaml') || path.endsWith('.yml')) return 'yaml';
  return 'plaintext';
}
