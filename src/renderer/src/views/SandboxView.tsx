import React, { useState } from 'react';
import type { Dialect, RunResult, TableMeta } from '../../../shared/types';
import { SqlEditor, ResultView } from '../components';

const PRESETS: { label: string; sql: string }[] = [
  {
    label: '员工按薪资排行',
    sql: 'SELECT name, dept, salary FROM employees ORDER BY salary DESC;'
  },
  {
    label: '各部门平均薪资',
    sql: "SELECT dept, AVG(salary) AS 平均薪资, COUNT(*) AS 人数 FROM employees GROUP BY dept ORDER BY 平均薪资 DESC;"
  },
  {
    label: '客户+订单 JOIN',
    sql: "SELECT c.name AS 客户, c.city, o.amount, o.status FROM customers c JOIN orders o ON o.customer_id = c.id WHERE o.status = 'paid' ORDER BY o.amount DESC;"
  }
];

export function SandboxView() {
  const [dialect, setDialect] = useState<Dialect>('tsql');
  const [sql, setSql] = useState(PRESETS[0].sql);
  const [result, setResult] = useState<RunResult | null>(null);
  const [tables, setTables] = useState<string[]>([]);
  const [desc, setDesc] = useState<TableMeta | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const r = await window.sqlHarbor.sandbox.run(sql, dialect);
      setResult(r);
    } finally {
      setBusy(false);
    }
  };

  const refreshTables = async () => {
    const t = await window.sqlHarbor.sandbox.tables();
    setTables(t);
  };

  const showDesc = async (name: string) => {
    const d = await window.sqlHarbor.sandbox.describe(name);
    setDesc(d);
  };

  const reset = async () => {
    const r = await window.sqlHarbor.sandbox.reset();
    setTables(r.tables);
    setResult(null);
  };

  return (
    <div className="view">
      <h2 className="page">🧪 沙箱查询</h2>
      <p className="page-sub">
        内置演示库 <b>shop</b>（离线、内存、可随时重置）。用 T-SQL / Oracle 风格写，工具会自动转译方言函数并提示差异。
      </p>

      <div className="card">
        <div className="row" style={{ marginBottom: 10 }}>
          <div className="seg">
            <button className={dialect === 'tsql' ? 'active' : ''} onClick={() => setDialect('tsql')}>
              T-SQL
            </button>
            <button className={dialect === 'oracle' ? 'active' : ''} onClick={() => setDialect('oracle')}>
              Oracle
            </button>
            <button className={dialect === 'plsql' ? 'active' : ''} onClick={() => setDialect('plsql')}>
              PL/SQL
            </button>
          </div>
          <div className="spacer" />
          <button className="btn small" onClick={reset}>
            ↻ 重置演示数据
          </button>
          <button className="btn small" onClick={refreshTables}>
            刷新表列表
          </button>
        </div>

        <div className="row" style={{ marginBottom: 8, gap: 6 }}>
          {PRESETS.map((p) => (
            <button key={p.label} className="btn small" onClick={() => setSql(p.sql)}>
              {p.label}
            </button>
          ))}
        </div>

        <SqlEditor value={sql} onChange={setSql} height={180} />
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" onClick={run} disabled={busy}>
            {busy ? '执行中…' : '▶ 执行'}
          </button>
        </div>

        {result && (
          <div style={{ marginTop: 12 }}>
            <ResultView r={result} />
          </div>
        )}
      </div>

      <div className="grid2" style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 14 }}>
        <div className="card" style={{ margin: 0 }}>
          <h3>表（点击看结构）</h3>
          {tables.length === 0 && <span style={{ color: 'var(--ink-2)' }}>（点"刷新表列表"加载）</span>}
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {tables.map((t) => (
              <li
                key={t}
                style={{
                  padding: '5px 8px',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontFamily: 'var(--mono)',
                  fontSize: 13,
                  background: desc?.name === t ? '#eef3fb' : 'transparent'
                }}
                onClick={() => showDesc(t)}
              >
                📄 {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="card" style={{ margin: 0 }}>
          <h3>表结构 {desc ? `· ${desc.name}` : ''}</h3>
          {desc ? (
            <>
              <table className="result-table">
                <thead>
                  <tr>
                    <th>列</th>
                    <th>类型</th>
                    <th>NOT NULL</th>
                    <th>主键</th>
                  </tr>
                </thead>
                <tbody>
                  {desc.columns.map((c) => (
                    <tr key={c.name}>
                      <td>{c.name}</td>
                      <td>{c.type}</td>
                      <td>{c.notnull ? '✓' : ''}</td>
                      <td>{c.pk ? '🔑' : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <pre className="box info" style={{ margin: '10px 0 0' }}>{desc.sql}</pre>
            </>
          ) : (
            <span style={{ color: 'var(--ink-2)' }}>← 点左边任意表</span>
          )}
        </div>
      </div>
    </div>
  );
}
