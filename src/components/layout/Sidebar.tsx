"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  clearCachedPortalUser,
  getCachedSidebarStats,
  setCachedSidebarStats,
} from "@/lib/client-session";
import {
  LayoutDashboard,
  Users,
  Send,
  MessageSquare,
  Bot,
  History,
  FileText,
  Plug,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  LogOut,
  X,
  Smartphone,
} from "lucide-react";

export function Sidebar({ user }: { user: any }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [unreadTotal, setUnreadTotal] = useState(() => getCachedSidebarStats()?.unreadTotal ?? 0);
  const [subscriberTotal, setSubscriberTotal] = useState<number | null>(
    () => getCachedSidebarStats()?.subscriberTotal ?? null
  );

  const isOwner = user?.role === "OWNER";
  const isAdmin = user?.role === "ADMIN" || isOwner;
  const tg = user?.organization?.telegramConfig;
  const isLive = Boolean(tg?.isLiveMode);
  const botUsername = tg?.botUsername ? `@${tg.botUsername}` : "@portal_demo_mock_bot";
  const webhookStatus = isLive
    ? tg?.usePolling
      ? "Polling Active"
      : tg?.webhookUrl
      ? "Webhook Ready"
      : "Live Connected"
    : "Mock Mode";

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("tg_sidebar_collapsed") : null;
    const isCol = saved === "true";
    setCollapsed(isCol);
    if (typeof document !== "undefined") {
      document.documentElement.style.setProperty("--sidebar-w", isCol ? "72px" : "240px");
    }
  }, []);

  const toggleCollapse = () => {
    const next = !collapsed;
    setCollapsed(next);
    if (typeof window !== "undefined") {
      localStorage.setItem("tg_sidebar_collapsed", String(next));
    }
    if (typeof document !== "undefined") {
      document.documentElement.style.setProperty("--sidebar-w", next ? "72px" : "240px");
    }
  };

  useEffect(() => {
    if (!user) return;
    const cached = getCachedSidebarStats();
    if (cached) {
      setUnreadTotal(cached.unreadTotal);
      setSubscriberTotal(cached.subscriberTotal);
      return;
    }

    let active = true;
    Promise.all([
      fetch("/api/conversations").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/contacts").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([convData, contactData]) => {
      if (!active) return;
      const unread = convData?.conversations
        ? convData.conversations.reduce((acc: number, c: any) => acc + (Number(c.unreadCount) || 0), 0)
        : 0;
      const subs = contactData?.contacts ? contactData.contacts.length : null;
      setUnreadTotal(unread);
      setSubscriberTotal(subs);
      setCachedSidebarStats(unread, subs);
    });

    return () => {
      active = false;
    };
  }, [user]);

  const handleLogout = async () => {
    clearCachedPortalUser();
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  const sections = [
    {
      label: "Overview",
      items: [{ name: "Dashboard", href: "/dashboard", icon: LayoutDashboard }],
    },
    {
      label: "Engage",
      items: [
        { name: "Shared Inbox", href: "/inbox", icon: MessageSquare, badge: unreadTotal },
        { name: "Subscribers", href: "/contacts", icon: Users },
        { name: "Campaigns", href: "/campaigns", icon: Send },
      ],
    },
    {
      label: "Automate",
      items: [
        { name: "Chatbot Builder", href: "/chatbot", icon: Bot },
        { name: "Message History", href: "/messages", icon: History },
        { name: "Files & Documents", href: "/files", icon: FileText },
      ],
    },
    {
      label: "System",
      items: [
        ...(isAdmin ? [{ name: "Integrations", href: "/integrations", icon: Plug }] : []),
        ...(isAdmin ? [{ name: "Audit Logs", href: "/audit-logs", icon: ShieldAlert }] : []),
        { name: "Telegram Account", href: "/telegram-account", icon: Smartphone },
        { name: "Settings", href: "/settings", icon: SlidersHorizontal },
        ...(isOwner ? [{ name: "Bot Configuration", href: "/config", icon: Settings, ownerOnly: true }] : []),
      ],
    },
  ];

  return (
    <>
      {/* Mobile Logo Button (opens/closes mobile drawer) */}
      <div className="lg:hidden fixed top-3 left-3 z-50">
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="w-10 h-10 rounded-xl bg-[#B26CFF] text-white flex items-center justify-center shadow-md hover:bg-[#9b4dff] transition-colors"
          aria-label="Toggle Sidebar"
          title="Toggle Menu"
        >
          {isOpen ? <X className="w-5 h-5" /> : <Send className="w-4 h-4" />}
        </button>
      </div>

      {/* Backdrop for mobile */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="lg:hidden fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-40"
        />
      )}

      {/* Collapsible Telegram Sidebar (240px expanded / 72px collapsed) */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-40 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-all duration-200 ${
          collapsed ? "w-[240px] lg:w-[72px]" : "w-[240px]"
        } ${isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        {/* Brand Logo Header (click logo to collapse/expand on desktop) */}
        <button
          type="button"
          onClick={toggleCollapse}
          title={collapsed ? "Click to expand sidebar" : "Click to collapse sidebar"}
          className={`w-full px-3.5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center ${
            collapsed ? "lg:justify-center" : "justify-start"
          } gap-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer`}
        >
          <div className="w-9 h-9 rounded-xl bg-[#B26CFF] text-white flex items-center justify-center shadow-sm flex-shrink-0">
            <Send className="w-4 h-4" />
          </div>
          <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
            <h1 className="font-bold text-sm tracking-tight text-slate-900 dark:text-white leading-tight truncate">
              Telegram Portal
            </h1>
            <p className="text-[11px] text-[#B26CFF] font-medium truncate">Bot API Workspace</p>
          </div>
        </button>

        {/* Top Bot Status Card (expanded only) */}
        {!collapsed && (
          <div className="px-3 pt-3">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{botUsername}</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#B26CFF] flex-shrink-0">
                  <span className={`w-2 h-2 rounded-full ${isLive ? "bg-[#B26CFF] animate-pulse" : "bg-amber-500"}`} />
                  {isLive ? "Online" : "Mock"}
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                <span>{webhookStatus}</span>
                <span>{subscriberTotal !== null ? `${subscriberTotal} subscribers` : "—"}</span>
              </div>
            </div>
          </div>
        )}

        {/* Grouped Navigation */}
        <nav className="flex-1 px-2.5 py-3 space-y-3.5 overflow-y-auto">
          {sections.map((section) => (
            <div key={section.label} className="space-y-1">
              {!collapsed && (
                <p className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {section.label}
                </p>
              )}
              {section.items.map((item: any) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    onClick={() => setIsOpen(false)}
                    title={collapsed ? item.name : undefined}
                    className={`relative flex items-center ${
                      collapsed ? "lg:justify-center px-2.5" : "justify-between px-3"
                    } py-2 rounded-xl text-[13px] font-medium transition-all ${
                      active
                        ? "bg-[#B26CFF] text-white shadow-sm font-semibold"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 flex-shrink-0 ${active ? "text-white" : "text-slate-400"}`} />
                      <span className={`truncate ${collapsed ? "lg:hidden" : ""}`}>{item.name}</span>
                    </div>

                    {item.badge > 0 && (
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                          collapsed ? "lg:absolute lg:top-1 lg:right-1 lg:px-1 lg:py-0 lg:text-[9px]" : ""
                        } ${active ? "bg-white text-[#B26CFF]" : "bg-[#B26CFF] text-white"}`}
                      >
                        {item.badge}
                      </span>
                    )}

                    {item.ownerOnly && !item.badge && !collapsed && (
                      <span
                        className={`text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-full ${
                          active ? "bg-white/20 text-white" : "bg-purple-50 dark:bg-purple-950 text-[#B26CFF]"
                        }`}
                      >
                        Owner
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* User Card & Logout */}
        <div className="p-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div
            className={`flex items-center ${
              collapsed ? "lg:justify-center p-1.5" : "justify-between p-2"
            } rounded-xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/60`}
          >
            <div className={`flex items-center gap-2.5 min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
              <div className="w-8 h-8 rounded-full bg-purple-100 dark:bg-purple-900/60 text-[#B26CFF] flex items-center justify-center font-bold text-xs flex-shrink-0">
                {user?.name?.[0] || "U"}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate leading-tight">
                  {user?.name || "User"}
                </p>
                <span className="inline-block text-[10px] font-bold tracking-wider uppercase text-[#B26CFF]">
                  {user?.role}
                </span>
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Log out"
              className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
