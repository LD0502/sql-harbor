import React from 'react';

export function AboutView() {
  return (
    <div className="view">
      <h2 className="page">ℹ️ 关于 SQL Harbor</h2>
      <p className="page-sub">开源桌面数据库学习工具 · 零门槛上手 SQL Server / Oracle / PL-SQL</p>

      <div className="card">
        <h3>它解决什么问题</h3>
        <p style={{ lineHeight: 1.8, color: 'var(--ink-2)' }}>
          学数据库的坎从来不是"不懂 SQL"，而是<b style={{ color: 'var(--ink)' }}>没有环境</b>——
          装 SQL Server 要半小时，装 Oracle 要一下午，PL/SQL 还得有实例。SQL Harbor 把练习环境做进桌面里：
          内置离线沙箱 + 即时判题 + 参考答案，学完随时连真实数据库验证。
        </p>
      </div>

      <div className="card">
        <h3>技术实现（对贡献者）</h3>
        <ul style={{ lineHeight: 1.9, color: 'var(--ink-2)' }}>
          <li><b>Electron + React + TypeScript</b>：三进程隔离，preload 只暴露类型化 API。</li>
          <li><b>练习沙箱</b>：sql.js（WASM 版 SQLite）内存库 + 方言转译层（TOP→LIMIT、ISNULL/NVL→COALESCE、SYSDATE、VARCHAR2/NUMBER 类型映射等），离线、秒级、可重置。</li>
          <li><b>判题引擎</b>：主进程里对每个练习执行 seed → 用户 SQL → 断言（结果矩阵 / 行数 / 建表结构 / 正则结构检查）。</li>
          <li><b>真实连接</b>：SQL Server 走 tedious（纯 JS）；Oracle 走 oracledb thin 模式（v6+，18c+ 零安装 Instant Client）。</li>
        </ul>
      </div>

      <div className="card">
        <h3>路线图</h3>
        <ul style={{ lineHeight: 1.9, color: 'var(--ink-2)' }}>
          <li>更多课程与练习（索引、事务、视图、函数、存储过程）</li>
          <li>PL/SQL 在线执行（嵌入 plsql 解释器或对接本地实例）</li>
          <li>Oracle 老版本 thick 模式（Instant Client）支持</li>
          <li>练习自动出题 / 自定义数据集 / 成绩导出</li>
        </ul>
      </div>

      <div className="footer">
        MIT License · SQL Harbor v0.1.0
      </div>
    </div>
  );
}
