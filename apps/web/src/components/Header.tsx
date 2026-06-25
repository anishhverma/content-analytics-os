import { Search, Bell, User } from "lucide-react";

export function Header() {
  return (
    <header className="h-16 border-b border-border bg-background/80 backdrop-blur-md flex items-center justify-between px-6 sticky top-0 z-10 transition-all">
      <div className="flex items-center flex-1">
        <div className="relative w-72 group">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground group-focus-within:text-emerald-500 transition-colors" />
          <input
            type="text"
            placeholder="Search content or insights..."
            className="w-full bg-muted border border-transparent rounded-full pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-emerald-500/50 focus:bg-background transition-all shadow-sm"
          />
        </div>
      </div>
      <div className="flex items-center gap-4">
        <button className="relative p-2 text-muted-foreground hover:text-foreground transition-colors rounded-full hover:bg-muted active:scale-95">
          <Bell className="h-5 w-5" />
          <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-emerald-500 border-2 border-background animate-pulse"></span>
        </button>
        <button className="h-9 w-9 rounded-full bg-gradient-to-tr from-emerald-500 to-emerald-300 text-black border border-emerald-500/30 flex items-center justify-center transition-all hover:shadow-[0_0_15px_rgba(16,185,129,0.4)] active:scale-95">
          <User className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
