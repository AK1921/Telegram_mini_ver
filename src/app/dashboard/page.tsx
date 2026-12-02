"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { usePortalUser } from "@/lib/client-session";
import {
  Send,
  CheckCheck,
  Eye,
  AlertTriangle,
  Users,
  FileText,
  Bot,
  TrendingUp,
} from "lucide-react";

export default function DashboardPage() {
  const { user } = usePortalUser();
  const [stats, setStats] = useState<any>(null);
  const [timeRange, setTimeRange] = useState("7d");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    fetch(`/api/dashboard/stats?range=${timeRange}&page=${page}&limit=8`)
      .then((res) => res.json())
      .then((data) => {
        setStats(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [user, timeRange, page]);

  if (!user || loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-[#B26CFF] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-slate-500">Loading Telegram Dashboard...</p>
        </div>
      </div>
    );
  }

  const kpis = stats?.kpis || {};
  const funnel = stats?.funnel || [];
  const recentActivity = stats?.recentActivity || [];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      <Sidebar user={user} />

      <div className="flex-1 lg:pl-[var(--sidebar-w,240px)] flex flex-col min-w-0">
        <Header user={user} />

        <main className="flex-1 p-6 md:p-8 space-y-8 max-w-7xl mx-auto w-full">
          {/* Header & Time Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Telegram Bot Analytics &amp; Delivery
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Real-time Telegram Bot API message metrics, subscriber activity, and delivery telemetry.
              </p>
            </div>

            <div className="inline-flex items-center p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm text-xs font-semibold">
              {["today", "7d", "30d"].map((range) => (
                <button
                  key={range}
                  onClick={() => setTimeRange(range)}
                  className={`px-3 py-1.5 rounded-lg transition-all capitalize ${
                    timeRange === range
                      ? "bg-[#B26CFF] text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {range === "today" ? "Today" : `Last ${range}`}
                </button>
              ))}
            </div>
          </div>

          {/* Primary KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>Total Sent</span>
                <Send className="w-4 h-4 text-[#B26CFF]" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
                {kpis.totalSent || 0}
              </p>
              <p className="text-[11px] text-emerald-600 font-semibold mt-1 flex items-center gap-1">
                <TrendingUp className="w-3 h-3" /> Dispatched
              </p>
            </div>

            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>Delivered</span>
                <CheckCheck className="w-4 h-4 text-emerald-500" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
                {kpis.totalDelivered || 0}
              </p>
              <p className="text-[11px] text-emerald-600 font-semibold mt-1">
                {kpis.deliveryRate}% Delivery Rate
              </p>
            </div>

            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>Read</span>
                <Eye className="w-4 h-4 text-[#B26CFF]" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
                {kpis.totalRead || 0}
              </p>
              <p className="text-[11px] text-[#B26CFF] font-semibold mt-1">
                {kpis.readRate}% Read Through
              </p>
            </div>

            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>Failed</span>
                <AlertTriangle className="w-4 h-4 text-rose-500" />
              </div>
              <p className="text-2xl font-bold text-rose-600 mt-2">
                {kpis.totalFailed || 0}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Auto-logged errors</p>
            </div>
          </div>

          {/* Telegram Operational Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-[#B26CFF]/10 border border-[#B26CFF]/20 rounded-2xl flex items-center justify-between">
              <div>
                <p className="text-xs text-purple-700 dark:text-purple-300 font-semibold">Telegram Subscribers</p>
                <p className="text-lg font-bold text-sky-900 dark:text-purple-100 mt-0.5">
                  {kpis.telegramSubscribers || 0} Connected
                </p>
              </div>
              <Users className="w-6 h-6 text-[#B26CFF]" />
            </div>

            <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center justify-between">
              <div>
                <p className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold">Files &amp; Media Sent</p>
                <p className="text-lg font-bold text-emerald-900 dark:text-emerald-100 mt-0.5">
                  {kpis.filesSent || 0} Transfers
                </p>
              </div>
              <FileText className="w-6 h-6 text-emerald-600" />
            </div>

            <div className="p-4 bg-purple-500/10 border border-purple-500/20 rounded-2xl flex items-center justify-between">
              <div>
                <p className="text-xs text-purple-700 dark:text-purple-300 font-semibold">Published Chatbot Flows</p>
                <p className="text-lg font-bold text-purple-900 dark:text-purple-100 mt-0.5">
                  {kpis.publishedBots || 0} Active Flows
                </p>
              </div>
              <Bot className="w-6 h-6 text-purple-600" />
            </div>
          </div>

          {/* Visual Stepped Delivery Funnel */}
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Delivery Funnel</h3>
                <p className="text-xs text-slate-500">Message progression from dispatch to read</p>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300">
                {kpis.deliveryRate || 0}% Delivery Efficiency
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {funnel.map((step: any, idx: number) => {
                const max = funnel[0]?.count || 1;
                const pct = Math.round((step.count / max) * 100);
                return (
                  <div
                    key={step.step}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Stage {idx + 1}
                      </span>
                      <span
                        className="text-[11px] font-bold px-2 py-0.5 rounded-full text-white"
                        style={{ backgroundColor: step.fill }}
                      >
                        {pct}%
                      </span>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{step.step}</p>
                      <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{step.count}</p>
                    </div>
                    <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${pct}%`, backgroundColor: step.fill }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Message Log with Pagination */}
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recent Message Log</h3>
              {stats?.pagination && (
                <span className="text-xs text-slate-400">
                  Page {stats.pagination.page} of {stats.pagination.totalPages} ({stats.pagination.total} total)
                </span>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold">
                    <th className="pb-3">Subscriber</th>
                    <th className="pb-3">Direction</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3">Message Snippet</th>
                    <th className="pb-3">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentActivity.map((item: any) => (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 font-medium">
                        {item.contactName}
                        <p className="text-[10px] text-slate-400">{item.phoneNumber}</p>
                      </td>
                      <td className="py-3">
                        <span
                          className={`px-2 py-0.5 rounded-md font-semibold text-[10px] ${
                            item.direction === "INBOUND"
                              ? "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300"
                              : "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300"
                          }`}
                        >
                          {item.direction}
                        </span>
                      </td>
                      <td className="py-3">
                        <span
                          className={`px-2 py-0.5 rounded-md font-semibold text-[10px] ${
                            item.status === "READ"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                              : item.status === "FAILED"
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3 max-w-xs truncate text-slate-600 dark:text-slate-400">{item.body}</td>
                      <td className="py-3 text-slate-400">
                        {new Date(item.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {stats?.pagination && stats.pagination.totalPages > 1 && (
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-slate-500">
                  Page {stats.pagination.page} of {stats.pagination.totalPages}
                </span>
                <button
                  disabled={page >= stats.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
