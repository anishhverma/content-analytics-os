import { Eye, Clock, DollarSign, Users, Sparkles, TrendingUp, Youtube, Instagram } from "lucide-react";
import { OverviewChart } from "@/components/OverviewChart";

export default function HomePage() {
  return (
    <>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Dashboard</h1>
          <p className="text-muted-foreground mt-1">Welcome back. Here's your content performance across all platforms.</p>
        </div>
        <div className="flex gap-2">
          <button className="bg-muted hover:bg-muted/80 text-foreground px-4 py-2 rounded-md text-sm font-medium transition-colors">
            Last 30 Days
          </button>
          <button className="bg-gradient-to-tr from-emerald-500 to-emerald-400 hover:from-emerald-400 hover:to-emerald-300 text-black px-4 py-2 rounded-md text-sm font-medium shadow-[0_0_15px_rgba(16,185,129,0.4)] transition-all">
            Download Report
          </button>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
        <KpiCard title="Total Views" value="2.4M" change="+12.5%" icon={<Eye className="h-4 w-4 text-emerald-500" />} />
        <KpiCard title="Watch Time (hrs)" value="145K" change="+8.2%" icon={<Clock className="h-4 w-4 text-blue-500" />} />
        <KpiCard title="Est. Revenue" value="$12,450" change="+24.1%" icon={<DollarSign className="h-4 w-4 text-amber-500" />} />
        <KpiCard title="Subscribers" value="1.2M" change="+2.4%" icon={<Users className="h-4 w-4 text-purple-500" />} />
      </div>

      <div className="grid gap-6 md:grid-cols-7 mb-8">
        <div className="md:col-span-4 lg:col-span-5 rounded-xl border border-border bg-card p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Views Overview</h2>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="flex items-center gap-1"><div className="h-2 w-2 rounded-full bg-emerald-500"></div> Views</span>
            </div>
          </div>
          <OverviewChart />
        </div>
        
        <div className="md:col-span-3 lg:col-span-2 rounded-xl border border-border bg-card p-6 shadow-sm flex flex-col relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-[40px] pointer-events-none group-hover:bg-emerald-500/20 transition-all duration-500"></div>
          <div className="flex items-center gap-2 mb-4">
            <div className="p-2 bg-emerald-500/20 rounded-md">
              <Sparkles className="h-5 w-5 text-emerald-500" />
            </div>
            <h2 className="text-lg font-semibold">AI Insight</h2>
          </div>
          <p className="text-sm text-foreground/80 leading-relaxed flex-1">
            Your recent YouTube Shorts are driving <strong className="text-emerald-500">40% more subscriber growth</strong> this week. 
            However, Instagram Reels retention drops at the 5-second mark. 
            <br/><br/>
            <strong>Recommendation:</strong> Move the hook text higher in your upcoming Reels.
          </p>
          <button className="mt-4 w-full py-2 bg-muted hover:bg-muted/80 rounded-md text-sm font-medium transition-colors">
            Ask Claude deeper
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="p-6 border-b border-border">
          <h2 className="text-lg font-semibold">Recent Content</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground bg-muted/50 uppercase">
              <tr>
                <th className="px-6 py-4 font-medium">Video</th>
                <th className="px-6 py-4 font-medium">Platform</th>
                <th className="px-6 py-4 font-medium">Published</th>
                <th className="px-6 py-4 font-medium">Views</th>
                <th className="px-6 py-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <ContentRow title="The Future of AI in 2026" platform="YouTube" date="2 days ago" views="145K" status="Trending" />
              <ContentRow title="My Workspace Setup" platform="Instagram" date="4 days ago" views="82K" status="Stable" />
              <ContentRow title="Why I switched to cursor" platform="YouTube" date="1 week ago" views="320K" status="Stable" />
              <ContentRow title="Quick tips for developers" platform="Instagram" date="1 week ago" views="45K" status="Stable" />
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function KpiCard({ title, value, change, icon }: { title: string, value: string, change: string, icon: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-6 shadow-sm hover:shadow-md transition-shadow group">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
        <div className="p-2 bg-muted rounded-md group-hover:scale-110 transition-transform">{icon}</div>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-bold">{value}</span>
        <span className="text-xs font-medium text-emerald-500 flex items-center bg-emerald-500/10 px-2 py-0.5 rounded-full">
          <TrendingUp className="h-3 w-3 mr-1" />
          {change}
        </span>
      </div>
    </div>
  );
}

function ContentRow({ title, platform, date, views, status }: { title: string, platform: string, date: string, views: string, status: string }) {
  const isYoutube = platform === "YouTube";
  return (
    <tr className="hover:bg-muted/30 transition-colors">
      <td className="px-6 py-4 font-medium text-foreground">{title}</td>
      <td className="px-6 py-4">
        <span className="flex items-center gap-2">
          {isYoutube ? <Youtube className="h-4 w-4 text-red-500" /> : <Instagram className="h-4 w-4 text-pink-500" />}
          {platform}
        </span>
      </td>
      <td className="px-6 py-4 text-muted-foreground">{date}</td>
      <td className="px-6 py-4 font-medium">{views}</td>
      <td className="px-6 py-4">
        <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${status === 'Trending' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-muted text-muted-foreground'}`}>
          {status}
        </span>
      </td>
    </tr>
  );
}
