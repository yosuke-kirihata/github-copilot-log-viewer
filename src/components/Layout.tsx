import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { IconLogo } from "./Icons";

function Navbar() {
  return (
    <nav className="shrink-0 bg-white border-b border-gray-200 shadow-sm px-5 h-12 flex items-center gap-3">
      <Link
        to="/"
        className="text-blue-600 font-bold hover:text-blue-500 flex items-center gap-2"
      >
        <IconLogo size={18} className="text-blue-500" />
        <span>Copilot Logs</span>
      </Link>
    </nav>
  );
}

export function CenteredLayout({ children }: { children: ReactNode }) {
  return (
    <div className="h-full flex flex-col">
      <Navbar />
      <div className="flex-1 overflow-y-auto bg-gray-50">
        <div className="max-w-5xl mx-auto px-6 py-8">{children}</div>
      </div>
    </div>
  );
}

export function SplitLayout({
  sidebar,
  children,
}: {
  sidebar: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="h-full flex flex-col">
      <Navbar />
      <div className="flex flex-1 overflow-hidden">
        <aside className="w-72 shrink-0 border-r border-gray-200 flex flex-col overflow-hidden bg-white">
          {sidebar}
        </aside>
        <main className="flex-1 overflow-hidden flex flex-col bg-gray-50">
          {children}
        </main>
      </div>
    </div>
  );
}
