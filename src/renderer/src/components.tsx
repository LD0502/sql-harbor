import React, { useEffect, useRef, useState } from 'react';
import { EditorView, lineNumbers, keymap } from '@codemirror/view';
import { EditorState, Extension } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { sql, MSSQL, PLSQL, StandardSQL } from '@codemirror/lang-sql';
import ReactMarkdown from 'react-markdown';
import type { Dialect, RunResult } from '../../shared/types';

// ---------- SQL 编辑器（CodeMirror 6，深色） ----------

export function SqlEditor({
  value,
  onChange,
  height = 200,
  readOnly = false,
  dialect = 'tsql'
}: {
  value: string;
  onChange?: (v: string) => void;
  height?: number;
  readOnly?: boolean;
  dialect?: Dialect;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // 创建编辑器（随 readOnly / dialect 变化重建）
  useEffect(() => {
    if (!hostRef.current) return;
    const sqlDialect = dialect === 'oracle' || dialect === 'plsql' ? PLSQL : MSSQL;
    const extensions: Extension[] = [
      lineNumbers(),
      history(),
      keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
      EditorState.tabSize.of(2),
      EditorView.lineWrapping,
      sql({ dialect: sqlDialect }),
      EditorView.theme({
        '&': { backgroundColor: '#0e1b2e', color: '#dbe4f0' },
        '&.cm-focused': { outline: 'none' },
        '.cm-gutters': { backgroundColor: '#0e1b2e', color: '#5b7398', border: 'none' },
        '.cm-activeLine': { backgroundColor: 'rgba(255,255,255,.05)' },
        '.cm-activeLineGutter': { backgroundColor: 'rgba(255,255,255,.05)' },
        '.cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground':
          { backgroundColor: '#1d3a5f' },
        '.cm-cursor': { borderLeftColor: '#7aa2ff' }
      }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) onChangeRef.current?.(update.state.doc.toString());
      })
    ];
    if (readOnly) extensions.push(EditorState.readOnly.of(true));
    const view = new EditorView({
      parent: hostRef.current,
      state: EditorState.create({ doc: value, extensions })
    });
    viewRef.current = view;
    return () => view.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly, dialect]);

  // 外部 value 变化（切换题目、点"重置/用参考"）时同步进编辑器
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const cur = view.state.doc.toString();
    if (cur !== value) {
      view.dispatch({ changes: { from: 0, to: cur.length, insert: value } });
    }
  }, [value]);

  return (
    <div className="editor-wrap" style={{ height }}>
      <div className="cm-host" ref={hostRef} style={{ height: '100%' }} />
    </div>
  );
}

// ---------- Markdown 渲染 ----------

export function Markdown({ children }: { children: string }) {
  return (
    <div className="md">
      <ReactMarkdown>{children}</ReactMarkdown>
    </div>
  );
}

// ---------- 结果表格 ----------

export function ResultView({ r }: { r: RunResult }) {
  if (!r.ok) {
    return (
      <>
        <div className="box err">✗ {r.error}</div>
        {r.notes && r.notes.length > 0 && (
          <div className="box warn">{r.notes.map((n) => '※ ' + n).join('\n')}</div>
        )}
      </>
    );
  }
  if (r.rows && r.columns) {
    return (
      <>
        <table className="result-table">
          <thead>
            <tr>
              {r.columns.map((c, i) => (
                <th key={i}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {r.rows.length === 0 ? (
              <tr>
                <td colSpan={r.columns.length} style={{ color: 'var(--ink-2)' }}>
                  （0 行）
                </td>
              </tr>
            ) : (
              r.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j}>
                      {cell === null ? <i style={{ color: 'var(--ink-2)' }}>NULL</i> : String(cell)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
        <div className="result-meta">
          {r.rows.length} 行
          {r.affected ? ` · 影响 ${r.affected}` : ''}
          {r.notes && r.notes.length > 0 ? ' · 有转译提示' : ''}
        </div>
        {r.notes && r.notes.length > 0 && (
          <div className="box warn">{r.notes.map((n) => '※ ' + n).join('\n')}</div>
        )}
      </>
    );
  }
  return (
    <div className="box ok">
      ✓ 执行成功（无结果集）{r.affected ? ` · 影响 ${r.affected} 行` : ''}
    </div>
  );
}

// ---------- 小工具 ----------

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): { data: T | null; loading: boolean; err: string | null; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let dead = false;
    setLoading(true);
    fn().then(
      (d) => {
        if (!dead) {
          setData(d);
          setErr(null);
          setLoading(false);
        }
      },
      (e: unknown) => {
        if (!dead) {
          setErr(String(e instanceof Error ? e.message : e));
          setLoading(false);
        }
      }
    );
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  return { data, loading, err, reload: () => setTick((t) => t + 1) };
}
