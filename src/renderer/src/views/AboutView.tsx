import React from 'react';

export function AboutView() {
  return (
    <div className="view">
      <h2 className="page">ℹ️ 关于 SQL Harbor</h2>
      <p className="page-sub">开源数据库学习工具 · 零门槛上手 SQL Server / Oracle</p>

      <div className="card">
        <h3>简介</h3>
        <p style={{ lineHeight: 1.8, color: 'var(--ink-2)' }}>
          内置离线沙箱 + 即时判题 + 参考答案，不装数据库也能学 SQL。
          学完随时连真实 SQL Server / Oracle 验证。桌面版与网页版共用同一套练习引擎，界面自适应 Web / 平板 / 手机。
        </p>
      </div>

      <div className="card">
        <h3>技术</h3>
        <ul style={{ lineHeight: 1.9, color: 'var(--ink-2)' }}>
          <li><b>Electron + React + TypeScript</b></li>
          <li><b>练习沙箱</b>：sql.js（WASM SQLite）内存库 + 方言转译，离线秒级判题</li>
          <li><b>真实连接</b>：SQL Server 走 tedious；Oracle 走 oracledb thin（19c 零安装）</li>
        </ul>
      </div>

      <div className="footer">
        MIT License · SQL Harbor v0.1.0 · 2026
      </div>
    </div>
  );
}
