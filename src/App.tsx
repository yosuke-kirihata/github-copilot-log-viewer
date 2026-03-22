import { Route, Routes } from "react-router-dom";
import WorkspacesPage from "./features/workspaces/WorkspacesPage";
import WorkspacePage from "./features/workspace/WorkspacePage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<WorkspacesPage />} />
      <Route path="/workspace/:wsId/*" element={<WorkspacePage />} />
    </Routes>
  );
}
