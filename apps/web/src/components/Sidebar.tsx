import Link from "next/link";
import { LayoutDashboard, Video, BarChart3, Sparkles, Settings } from "lucide-react";

export function Sidebar() {
  return (
    <aside className="w-64 border-r border-border bg-card flex-shrink-0 hidden md:flex flex-col">
      <div className="p-6">
        <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
          <div className="h-6 w-6 rounded-md bg-emerald-500 flex items-center justify-center shadow-[0_0_15px_rgba(16,185,129,0.5)]">
            <BarChart3 className="h-4 w-4 text-black" />
          </div>
          Content OS
        </h1>
      </div>
      <nav className="flex-1 px-4 space-y-2">
        <NavItem href="/" icon={<LayoutDashboard className="h-4 w-4" />} label="Dashboard" active />
        <NavItem href="/content" icon={<Video className="h-4 w-4" />} label="Content" />
        <NavItem href="/analytics" icon={<BarChart3 className="h-4 w-4" />} label="Analytics" />
        <NavItem href="/ai" icon={<Sparkles className="h-4 w-4" />} label="AI Insights" />
      </nav>
      <div className="p-4 border-t border-border">
        <NavItem href="/settings" icon={<Settings className="h-4 w-4" />} label="Settings" />
      </div>
    </aside>
  );
}

function NavItem({ href, icon, label, active }: { href: string; icon: React.ReactNode; label: string; active?: boolean }) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-3 px-3 py-2 rounded-md transition-all duration-200 group ${
        active
          ? "bg-emerald-500/10 text-emerald-500 font-medium"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      <span className={`transition-transform duration-200 ${!active && "group-hover:scale-110"}`}>{icon}</span>
      <span>{label}</span>
    </Link>
  );
}
