"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { usePortalUser } from "@/lib/client-session";
import { History, Search, ArrowDownLeft, ArrowUpRight, FileText } from "lucide-react";

export default function MessageHistoryPage() {
  const { user } = usePortalUser();
  const [messages, setMessages] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadHistory = async (targetPage = page) => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set("page", String(targetPage));
    params.set("limit", "15");
    if (search) params.set("search", search);
    if (direction) params.set("direction", direction);
    const res = await fetch(`/api/messages/history?${params.toString()}`);
    const data = await res.json();
    setMessages(data.messages || []);
    setPagination(data.pagination || null);
    setLoading(false);
  };

  useEffect(() => {
    if (user) loadHistory(page);
  }, [user, direction, page]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <Sidebar user={user} />
      <div className="flex-1 lg:pl-[var(--sidebar-w,240px)] flex flex-col min-w-0">
        <Header user={user} />
        <main className="p-6 max-w-6xl w-full mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <History className="w-6 h-6 text-[#B26CFF]" />
                Telegram Message History
              </h1>
              <p className="text-sm text-slate-500">
                Complete delivery log of inbound and outbound Telegram messages and bot replies.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={direction}
                onChange={(e) => {
                  setPage(1);
                  setDirection(e.target.value);
                }}
                className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium"
              >
                <option value="">All Directions</option>
                <option value="OUTBOUND">Outbound</option>
                <option value="INBOUND">Inbound</option>
              </select>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setPage(1);
                  loadHistory(1);
                }}
                className="relative"
              >
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search messages..."
                  className="pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs"
                />
              </form>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">Loading messages...</div>
            ) : messages.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No messages found.</div>
            ) : (
              <>
              {/* Mobile Card View */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {messages.map((m) => (
                  <div key={m.id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${
                          m.direction === "INBOUND"
                            ? "bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300"
                            : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                        }`}
                      >
                        {m.direction === "INBOUND" ? (
                          <ArrowDownLeft className="w-3 h-3" />
                        ) : (
                          <ArrowUpRight className="w-3 h-3" />
                        )}
                        {m.direction}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold text-[10px] ${
                          m.status === "FAILED" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {m.contact?.name || "Subscriber"}{" "}
                      <span className="font-mono font-normal text-[11px] text-slate-400">
                        ({m.contact?.telegramChatId || m.contact?.phoneNumber})
                      </span>
                    </p>
                    <p className="text-slate-700 dark:text-slate-300 break-words">
                      {m.fileName && (
                        <span className="inline-flex items-center gap-1 text-[#B26CFF] mr-1.5 font-medium">
                          <FileText className="w-3 h-3" /> {m.fileName}
                        </span>
                      )}
                      {m.body}
                    </p>
                    <p className="text-[11px] text-slate-400">{new Date(m.createdAt).toLocaleString()}</p>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Direction</th>
                      <th className="px-4 py-3">Subscriber</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Message</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {messages.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${
                              m.direction === "INBOUND"
                                ? "bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300"
                                : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                            }`}
                          >
                            {m.direction === "INBOUND" ? (
                              <ArrowDownLeft className="w-3 h-3" />
                            ) : (
                              <ArrowUpRight className="w-3 h-3" />
                            )}
                            {m.direction}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">
                          {m.contact?.name || "Subscriber"}
                          <div className="text-[10px] text-slate-400 font-mono">
                            {m.contact?.telegramChatId || m.contact?.phoneNumber}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px]">
                            {m.type}
                          </span>
                        </td>
                        <td className="px-4 py-3 max-w-md truncate text-slate-700 dark:text-slate-300">
                          {m.fileName && (
                            <span className="inline-flex items-center gap-1 text-[#B26CFF] mr-1.5 font-medium">
                              <FileText className="w-3 h-3" /> {m.fileName}
                            </span>
                          )}
                          {m.body}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold text-[10px] ${
                              m.status === "FAILED"
                                ? "bg-rose-50 text-rose-700"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {m.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                          {new Date(m.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}

            {pagination && pagination.totalPages > 1 && (
              <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-slate-500">
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
                </span>
                <button
                  disabled={page >= pagination.totalPages}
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
