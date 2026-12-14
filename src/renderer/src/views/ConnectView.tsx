import React, { useState } from 'react';
import type { ConnConfig, QueryResult, SchemaObject, ConnTestResult } from '../../../shared/types';
import { SqlEditor, ResultView } from '../components';

export function ConnectView() {
  const [kind, setKind] = useState<'mssql' | 'oracle'>('mssql');
  const [server, setServer] = useState('localhost');
  const [port, setPort] = useState('1433');
  const [database, setDatabase] = useState('master');
  const [user, setUser] = useState('sa');
  const [password, setPassword] = useState('');
  const [test, setTest] = useState<ConnTestResult | null>(null);
  const [busy, setBusy] = useState(false);

  const [sql, setSql] = useState('SELECT TOP 10 * FROM sys.tables ORDER BY create_date DESC;');
  const [qres, setQres] = useState<QueryResult | null>(null);
  const [schemas, setSchemas] = useState<SchemaObject[] | null>(null);

  const cfg = (): ConnConfig => ({
    kind,
    server,
    port: Number(port) || (kind === 'mssql' ? 1433 : 1521),
    user,
    password,
    database
  });

  const doTest = async () => {
    setBusy(true);
    setTest(null);
    try {
      setTest(await window.sqlHarbor.conn.test(cfg()));
    } finally {
      setBusy(false);
    }
  };

  const doQuery = async () => {
    setBusy(true);
    setQres(null);
    try {
      setQres(await window.sqlHarbor.conn.query(cfg(), sql));
    } finally {
      setBusy(false);
    }
  };

  const doSchemas = async () => {
    setBusy(true);
    try {
      setSchemas(await window.sqlHarbor.conn.schemas(cfg()));
    } catch (e) {
      setQres({ ok: false, error: String(e instanceof Error ? e.message : e), rows: null, columns: null, affected: 0, ms: 0 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="view">
      <h2 className="page">🔌 连接真实数据库</h2>
      <p className="page-sub">
        把沙箱里学的语句，粘到真实数据库验证。SQL Server 可用免费的 LocalDB；Oracle 需要 18c+ 实例（thin 模式零安装）。
      </p>

      <div className="card">
        <h3>连接信息</h3>
        <div className="row" style={{ marginBottom: 12 }}>
          <div className="seg">
            <button className={kind === 'mssql' ? 'active' : ''} onClick={() => { setKind('mssql'); setPort('1433'); setDatabase('master'); setSql('SELECT TOP 10 * FROM sys.tables ORDER BY create_date DESC;'); }}>
              SQL Server
            </button>
            <button className={kind === 'oracle' ? 'active' : ''} onClick={() => { setKind('oracle'); setPort('1521'); setDatabase('ORCLCDB'); setSql('SELECT table_name FROM user_tables ORDER BY table_name FETCH FIRST 10 ROWS ONLY;'); }}>
              Oracle
            </button>
          </div>
        </div>

        <div className="grid2">
          <div className="dlg-field">
            <label>服务器 (host)</label>
            <input value={server} onChange={(e) => setServer(e.target.value)} placeholder="localhost 或 IP" />
          </div>
          <div className="dlg-field">
            <label>端口</label>
            <input value={port} onChange={(e) => setPort(e.target.value)} />
          </div>
          <div className="dlg-field">
            <label>数据库</label>
            <input value={database} onChange={(e) => setDatabase(e.target.value)} />
          </div>
          <div className="dlg-field">
            <label>用户名</label>
            <input value={user} onChange={(e) => setUser(e.target.value)} />
          </div>
          <div className="dlg-field" style={{ gridColumn: '1 / -1' }}>
            <label>密码</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
        </div>

        <div className="row">
          <button className="btn primary" onClick={doTest} disabled={busy}>
            {busy ? '连接中…' : '测试连接'}
          </button>
          <button className="btn" onClick={doSchemas} disabled={busy}>
            浏览对象
          </button>
        </div>
        {test && (
          <div className={`box ${test.ok ? 'ok' : 'err'}`}>
            {test.ok ? '✓ ' + test.message : '✗ ' + test.message}
            {test.banner && <div style={{ opacity: 0.8, fontSize: 12, marginTop: 4 }}>{test.banner}</div>}
          </div>
        )}
      </div>

      {schemas && (
        <div className="card">
          <h3>数据库对象（{schemas.length}）</h3>
          <div className="result-table-wrap" style={{ maxHeight: 260, overflow: 'auto' }}>
            <table className="result-table">
              <thead>
                <tr>
                  <th>类型</th>
                  <th>名称</th>
                  <th>归属</th>
                </tr>
              </thead>
              <tbody>
                {schemas.map((o, i) => (
                  <tr key={i}>
                    <td>{o.kind}</td>
                    <td>{o.name}</td>
                    <td>{o.owner ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card">
        <h3>查询编辑器</h3>
        <SqlEditor value={sql} onChange={setSql} height={160} />
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" onClick={doQuery} disabled={busy}>
            ▶ 在真实库执行
          </button>
        </div>
        {qres && <div style={{ marginTop: 10 }}><ResultView r={{ ok: qres.ok, error: qres.error, rows: qres.rows, columns: qres.columns, affected: qres.affected }} /><div className="result-meta">{qres.ms} ms</div></div>}
      </div>

      <div className="card">
        <h3>连不上？先看这里</h3>
        <ul style={{ lineHeight: 1.9, color: 'var(--ink-2)' }}>
          <li><b>SQL Server</b>：确认 SQL Server Browser / 实例已启动，防火墙放行 1433；sa 登录需在"安全性"里启用 SQL Server 和 Windows 身份验证的<b>混合模式</b>。</li>
          <li><b>LocalDB（零安装）</b>：安装 SQL Server Express 后，用 SQLCMD 执行 <code className="kbd">sqlcmd -l</code> 看可用实例，本工具填 <code className="kbd">.\LDB1</code> 之类的实例名（服务器栏）。</li>
          <li><b>Oracle</b>：18c+ 走 thin 模式直接连；11g/12c 需要 Oracle Instant Client（thick 模式，二期支持）。</li>
          <li>本工具只在内存中连接、执行完即断开，不保存账号密码。</li>
        </ul>
      </div>
    </div>
  );
}
