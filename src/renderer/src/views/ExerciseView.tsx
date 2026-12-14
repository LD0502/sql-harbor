import React, { useMemo, useState } from 'react';
import { EX_MAP } from '../../../shared/exercises';
import type { ExerciseReport } from '../../../shared/types';
import { SqlEditor, Markdown } from '../components';

export function ExerciseView({ exId, onPass, onBack }: { exId: string; onPass: () => void; onBack: () => void }) {
  const ex = EX_MAP[exId];
  const [sql, setSql] = useState(ex?.starterSql ?? '');
  const [report, setReport] = useState<ExerciseReport | null>(null);
  const [showSolution, setShowSolution] = useState(false);
  const [running, setRunning] = useState(false);

  const dialectLabel = useMemo(() => {
    if (!ex) return '';
    return ex.dialect === 'tsql' ? 'SQL Server (T-SQL)' : ex.dialect === 'oracle' ? 'Oracle' : 'PL/SQL';
  }, [ex]);

  if (!ex) return null;

  const submit = async () => {
    setRunning(true);
    setReport(null);
    try {
      const r = await window.sqlHarbor.exercise.run(ex, sql);
      setReport(r);
      if (r.passed) onPass();
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="view">
      <div className="lesson-head">
        <h2 className="page">{ex.title}</h2>
        <span className="badge">{dialectLabel}</span>
        <span className="badge orange">难度 {ex.level}/5</span>
      </div>
      <p className="page-sub">在下方编辑器写 SQL → 点「提交判题」。练习环境自动初始化数据，可反复试错。</p>

      <div className="card">
        <h3>📌 任务</h3>
        <Markdown>{ex.task}</Markdown>
      </div>

      <div className="card">
        <h3>💡 知识点</h3>
        <Markdown>{ex.brief}</Markdown>
      </div>

      <div className="card">
        <h3>
          ✏️ 写你的 SQL
          <span className="badge green" style={{ marginLeft: 10 }}>沙箱 · 离线</span>
        </h3>
        <SqlEditor value={sql} onChange={setSql} height={220} />
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" onClick={submit} disabled={running}>
            {running ? '判题中…' : '提交判题'}
          </button>
          <button className="btn" onClick={() => setSql(ex.starterSql ?? '')}>重置</button>
          <button className="btn" onClick={() => setShowSolution((s) => !s)}>
            {showSolution ? '隐藏参考' : '显示参考答案'}
          </button>
          <button className="btn" onClick={() => setSql(ex.solution ?? '')} title="把参考答案填入编辑器（判题仍走你自己提交的）">
            用参考填进编辑器
          </button>
        </div>

        {showSolution && ex.solution && (
          <div className="editor-wrap" style={{ marginTop: 10, height: 180 }}>
            <SqlEditor value={ex.solution} readOnly height={180} />
          </div>
        )}

        {report && (
          <div style={{ marginTop: 14 }}>
            {report.userSqlError && <div className="box err">{report.userSqlError}</div>}
            <div className={`box ${report.passed ? 'ok' : report.userSqlError?.includes('SQL 执行出错') ? 'warn' : 'warn'}`}>
              {report.passed
                ? '✅ 全部通过！这道题你拿下了。'
                : report.results.some((c) => c.ok)
                  ? '🟡 部分通过——看下面哪条还没满足。'
                  : '🔴 还没通过。对照期望值再改改。'}
            </div>
            <ul className="check-list">
              {report.results.map((c, i) => (
                <li key={i}>
                  <span className={`mark ${c.ok ? 'pass' : 'fail'}`}>{c.ok ? '✓' : '✗'}</span>
                  <span>{c.description}</span>
                  {c.detail && <span className="detail">{c.detail}</span>}
                </li>
              ))}
            </ul>
            {report.passed && (
              <button className="btn primary" style={{ marginTop: 10 }} onClick={onBack}>
                完成，回到学习路径 →
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
