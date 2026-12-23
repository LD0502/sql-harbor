import React, { useEffect, useMemo, useState } from 'react';
import { CURRICULUM, EX_MAP, EXERCISES } from '../../shared/exercises';
import { LessonView } from './views/LessonView';
import { ExerciseView } from './views/ExerciseView';
import { SandboxView } from './views/SandboxView';
import { ConnectView } from './views/ConnectView';
import { AboutView } from './views/AboutView';

type View =
  | { kind: 'home' }
  | { kind: 'lesson'; id: string }
  | { kind: 'exercise'; id: string }
  | { kind: 'sandbox' }
  | { kind: 'connect' }
  | { kind: 'about' };

const LS_KEY = 'sql-harbor-progress-v1';

// ---- hash 深链：#/lesson/l1、#/exercise/ex-where、#/sandbox ...（也用于无头截图） ----
function hashToView(): View {
  const h = (typeof location !== 'undefined' ? location.hash : '').replace(/^#\/?/, '');
  const [k, id] = h.split('/');
  if (k === 'lesson' && id && CURRICULUM.some((l) => l.id === id)) return { kind: 'lesson', id };
  if (k === 'exercise' && id && EX_MAP[id]) return { kind: 'exercise', id };
  if (k === 'sandbox') return { kind: 'sandbox' };
  if (k === 'connect') return { kind: 'connect' };
  if (k === 'about') return { kind: 'about' };
  return { kind: 'home' };
}

function viewToHash(v: View): string {
  switch (v.kind) {
    case 'home':
      return '';
    case 'lesson':
      return `#/lesson/${v.id}`;
    case 'exercise':
      return `#/exercise/${v.id}`;
    case 'sandbox':
      return '#/sandbox';
    case 'connect':
      return '#/connect';
    case 'about':
      return '#/about';
  }
}

function loadDone(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(LS_KEY) || '[]') as string[]);
  } catch {
    return new Set();
  }
}

export default function App() {
  const [view, setView] = useState<View>(hashToView);
  const [done, setDone] = useState<Set<string>>(loadDone);
  const [navOpen, setNavOpen] = useState(false);

  // 导航 = 改 view + 同步 hash（支持后退/刷新定位）；移动端每次切换自动收起侧栏
  const nav = (v: View) => {
    setView(v);
    setNavOpen(false);
    const h = viewToHash(v);
    if (typeof location !== 'undefined' && location.hash !== h) location.hash = h;
  };

  useEffect(() => {
    const onHash = () => setView(hashToView());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    localStorage.setItem(LS_KEY, JSON.stringify([...done]));
  }, [done]);

  const markDone = (id: string) => setDone((s) => new Set(s).add(id));

  const doneCount = useMemo(() => EXERCISES.filter((e) => done.has(e.id)).length, [done]);

  const sidebar = (
    <aside className={`sidebar ${navOpen ? 'open' : ''}`}>
      <div className="brand">
        <h1>
          <span className="logo">▚</span>SQL Harbor
        </h1>
        <div className="sub">零门槛上手 SQL Server · Oracle<br />边学边练 · 一用就会</div>
      </div>

      <nav className="nav-section">
        <div className="nav-title">学习</div>
        <div className={`nav-item ${view.kind === 'home' ? 'active' : ''}`} onClick={() => nav({ kind: 'home' })}>
          <span>🏠</span> 学习路径
          <span className="done">{doneCount}/{EXERCISES.length}</span>
        </div>
        {CURRICULUM.map((l) => (
          <div key={l.id} className={`nav-item ${view.kind === 'lesson' && view.id === l.id ? 'active' : ''}`} onClick={() => nav({ kind: 'lesson', id: l.id })}>
            <span>📘</span> {l.title.split('·')[0].trim()}
          </div>
        ))}
      </nav>

      <nav className="nav-section">
        <div className="nav-title">工作台</div>
        <div className={`nav-item ${view.kind === 'sandbox' ? 'active' : ''}`} onClick={() => nav({ kind: 'sandbox' })}>
          <span>🧪</span> 沙箱查询
        </div>
        <div className={`nav-item ${view.kind === 'connect' ? 'active' : ''}`} onClick={() => nav({ kind: 'connect' })}>
          <span>🔌</span> 连接数据库
        </div>
        <div className={`nav-item ${view.kind === 'about' ? 'active' : ''}`} onClick={() => nav({ kind: 'about' })}>
          <span>ℹ️</span> 关于
        </div>
      </nav>
    </aside>
  );

  return (
    <div className="app">
      {/* 移动端顶栏（≥769px 隐藏）：汉堡 + 品牌 */}
      <div className="mbar">
        <button className="mbar-btn" onClick={() => setNavOpen(true)} aria-label="打开菜单">☰</button>
        <span className="mbar-brand"><span className="logo">▚</span>SQL Harbor</span>
        <span className="mbar-progress">{doneCount}/{EXERCISES.length}</span>
      </div>
      {navOpen && <div className="scrim" onClick={() => setNavOpen(false)} />}

      {sidebar}

      <main className="main">
        {view.kind === 'home' && (
          <div className="view">
            <div className="card hero" >
              <h2>你好，这里是 SQL Harbor 👋</h2>
              <p>
                不需要装 SQL Server，也不需要 Oracle：内置沙箱 + 即时判题，从 <b>建库建表</b> 到
                <b> 增删改查 </b>再到 <b>方言差异</b>，边学边练。学完每一课，随时连真实数据库验证。
              </p>
              <div className="row">
                <button className="btn primary" onClick={() => nav({ kind: 'lesson', id: 'l1' })}>
                  开始第 1 课 →
                </button>
                <button className="btn ghost-on-dark" onClick={() => nav({ kind: 'sandbox' })}>
                  先玩玩沙箱
                </button>
              </div>
            </div>

            <div className="grid2">
              <div className="card">
                <h3>📈 学习进度</h3>
                <div className="big-num">
                  {doneCount}
                  <span className="big-num-unit"> / {EXERCISES.length} 练习</span>
                </div>
                <div className="progress">
                  <div style={{ width: `${(doneCount / Math.max(EXERCISES.length, 1)) * 100}%` }} />
                </div>
              </div>
              <div className="card">
                <h3>🧭 学习路径</h3>
                <ul className="path-list">
                  {CURRICULUM.map((l) => (
                    <li key={l.id} style={{ cursor: 'pointer' }} onClick={() => nav({ kind: 'lesson', id: l.id })}>
                      {l.title}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="card">
              <h3>⚡ 三栏工作方式</h3>
              <div className="grid3">
                <div>
                  <b>① 看</b><br />
                  <span className="dim">每课先讲知识点与易错点（对照表、示例）。</span>
                </div>
                <div>
                  <b>② 练</b><br />
                  <span className="dim">在内置沙箱写 SQL，点"提交判题"即时看到对错与原因。</span>
                </div>
                <div>
                  <b>③ 验</b><br />
                  <span className="dim">连上真实 SQL Server / Oracle，把练习原句跑一遍。</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {view.kind === 'lesson' && (
          <LessonView
            lessonId={view.id}
            onExercise={(id) => nav({ kind: 'exercise', id })}
            onLesson={(id) => nav({ kind: 'lesson', id })}
          />
        )}
        {view.kind === 'exercise' && (
          <ExerciseView
            exId={view.id}
            onPass={() => markDone(view.id)}
            onBack={() => nav({ kind: 'home' })}
          />
        )}
        {view.kind === 'sandbox' && <SandboxView />}
        {view.kind === 'connect' && <ConnectView />}
        {view.kind === 'about' && <AboutView />}
      </main>
    </div>
  );
}
