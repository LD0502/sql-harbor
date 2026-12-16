import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { installWebApi } from '../../web/install';

// 网页版入口：先安装浏览器版 window.sqlHarbor（sql.js 沙箱 + 本地后端代理），
// 再挂载 React。桌面 Electron 走 main.tsx（preload 注入 API，不经过这里）。
installWebApi();

const root = createRoot(document.getElementById('root')!);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
