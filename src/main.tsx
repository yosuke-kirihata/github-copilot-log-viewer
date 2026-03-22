import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import "./index.css";
import { prefetchWorkspaces } from "./services/workspace";

// アプリ起動と同時にワークスペース一覧のフェッチを開始する
void prefetchWorkspaces();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
);
