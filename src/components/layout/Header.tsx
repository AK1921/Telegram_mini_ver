"use client";

import { Bot, ShieldCheck, Infinity as InfinityIcon } from "lucide-react";

export function Header({ user }: { user: any }) {
  const org = user?.organization;
  const tg = org?.telegramConfig;
  const isLive = Boolean(tg?.isLiveMode);
  const botHandle = tg?.botUsername ? `@${tg.botUsername}` : "No live bot connected";

  return (
    <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-4 pl-10 lg:pl-0">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white leading-tight">
            {org?.name || "Telegram Management Portal"}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Bot className="w-3.5 h-3.5 text-sky-500" />
            <span>{isLive ? botHandle : "Mock Bot (@portal_demo_mock_bot)"}</span>
          </p>
        </div>

        {/* Mode Status Pill */}
        <div
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
            isLive
              ? "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800"
              : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isLive ? "bg-sky-500 animate-pulse" : "bg-amber-500"
            }`}
          />
          {isLive ? "LIVE TELEGRAM BOT API" : "MOCK SIMULATOR MODE"}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden md:flex items-center gap-2 px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300">
          <ShieldCheck className="w-3.5 h-3.5 text-sky-600" />
          <span>No 24h Window</span>
          <span className="text-slate-300 dark:text-slate-600">•</span>
          <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
            <InfinityIcon className="w-3.5 h-3.5" /> Free Bot API
          </span>
        </div>
      </div>
    </header>
  );
}
