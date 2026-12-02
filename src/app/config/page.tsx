"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import {
  Bot,
  ShieldCheck,
  Lock,
  Key,
  CheckCircle2,
  AlertCircle,
  Copy,
  RefreshCw,
  Webhook,
  Terminal,
  Trash2,
} from "lucide-react";

export default function BotConfigPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [polling, setPolling] = useState(false);
  const [webhookBusy, setWebhookBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [botToken, setBotToken] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [defaultChatId, setDefaultChatId] = useState("");
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [usePolling, setUsePolling] = useState(false);
  const [botInfo, setBotInfo] = useState<{ id?: string; username?: string; first_name?: string } | null>(null);
  const [webhookInfo, setWebhookInfo] = useState<any>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => {
        if (!res.ok) throw new Error("Unauthorized");
        return res.json();
      })
      .then((data) => {
        if (!data.user) router.push("/login");
        else {
          setUser(data.user);
          if (data.user.role !== "OWNER") {
            setLoading(false);
            return;
          }
          loadConfig();
        }
      })
      .catch(() => router.push("/login"));
  }, [router]);

  const loadConfig = async () => {
    try {
      const res = await fetch("/api/telegram/config");
      const data = await res.json();
      const c = data.config || {};
      setBotToken(c.botTokenMasked || "");
      setWebhookSecret(c.webhookSecretMasked || "");
      setWebhookUrl(c.webhookUrl || "");
      setDefaultChatId(c.defaultChatId || "");
      setIsLiveMode(Boolean(c.isLiveMode));
      setUsePolling(Boolean(c.usePolling));
      if (c.botUsername || c.botId) {
        setBotInfo({ id: c.botId, username: c.botUsername, first_name: c.botFirstName });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e?: React.FormEvent, overrideLive?: boolean) => {
    if (e) e.preventDefault();
    setSaving(true);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/telegram/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botToken,
          webhookSecret,
          webhookUrl,
          defaultChatId,
          isLiveMode: overrideLive !== undefined ? overrideLive : isLiveMode,
          usePolling,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save configuration");
      setStatusBanner({ type: "success", text: "Telegram bot configuration saved and encrypted." });
      await loadConfig();
    } catch (err: any) {
      setStatusBanner({ type: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/telegram/config/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ botToken }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Connection test failed");
      setBotInfo({
        id: String(data.bot.id),
        username: data.bot.username,
        first_name: data.bot.first_name,
      });
      setStatusBanner({ type: "success", text: data.message });
    } catch (err: any) {
      setStatusBanner({ type: "error", text: err.message });
    } finally {
      setTesting(false);
    }
  };

  const handleWebhookAction = async (action: "register" | "delete" | "commands" | "info") => {
    setWebhookBusy(true);
    setStatusBanner(null);
    try {
      if (action === "info") {
        const res = await fetch("/api/telegram/config/webhook");
        const data = await res.json();
        setWebhookInfo(data.info || data);
        return;
      }
      const res = await fetch("/api/telegram/config/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, webhookUrl }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Webhook action failed");
      setStatusBanner({
        type: "success",
        text: data.description || `Action '${action}' completed successfully.`,
      });
    } catch (err: any) {
      setStatusBanner({ type: "error", text: err.message });
    } finally {
      setWebhookBusy(false);
    }
  };

  const handlePollNow = async () => {
    setPolling(true);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/telegram/poll", { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Polling failed");
      setStatusBanner({
        type: "success",
        text: `Polled Telegram updates: ${data.processed} update(s) processed.`,
      });
    } catch (err: any) {
      setStatusBanner({ type: "error", text: err.message });
    } finally {
      setPolling(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="w-8 h-8 border-4 border-[#B26CFF] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (user?.role !== "OWNER") {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
        <Sidebar user={user} />
        <div className="flex-1 lg:pl-[var(--sidebar-w,240px)] flex flex-col min-w-0">
          <Header user={user} />
          <main className="p-8 flex items-center justify-center flex-1">
            <div className="max-w-md bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-2xl p-6 text-center space-y-3">
              <Lock className="w-10 h-10 text-rose-500 mx-auto" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Owner Access Required</h2>
              <p className="text-sm text-slate-500">
                Only the workspace Owner can view or modify encrypted BotFather credentials and webhook secrets.
              </p>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <Sidebar user={user} />
      <div className="flex-1 lg:pl-[var(--sidebar-w,240px)] flex flex-col min-w-0">
        <Header user={user} />

        <main className="p-6 max-w-5xl w-full mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Bot className="w-6 h-6 text-[#B26CFF]" />
                Telegram Bot Configuration
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Encrypted @BotFather credential vault, connection status, and webhook management.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !isLiveMode;
                setIsLiveMode(next);
                handleSave(undefined, next);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                isLiveMode
                  ? "bg-[#B26CFF] text-white border-sky-600 shadow-md shadow-[#B26CFF]/20"
                  : "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300"
              }`}
            >
              {isLiveMode ? "Mode: LIVE TELEGRAM BOT" : "Mode: MOCK SIMULATOR (Click to Go Live)"}
            </button>
          </div>

          {statusBanner && (
            <div
              className={`p-4 rounded-xl border flex items-center gap-3 text-sm ${
                statusBanner.type === "success"
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                  : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
              }`}
            >
              {statusBanner.type === "success" ? (
                <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
              )}
              <span>{statusBanner.text}</span>
            </div>
          )}

          {/* Bot Connection & Information Card */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <p className="text-xs font-semibold text-slate-400 uppercase">Connection Status</p>
              <p className="text-lg font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${isLiveMode ? "bg-emerald-500" : "bg-amber-500"}`} />
                {isLiveMode ? "Live Bot API" : "Mock Mode"}
              </p>
              <p className="text-xs text-slate-500 mt-1">AES-256-GCM Encrypted Vault</p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <p className="text-xs font-semibold text-slate-400 uppercase">Bot Identity</p>
              <p className="text-lg font-bold text-[#B26CFF] dark:text-purple-400 mt-1">
                {botInfo?.username ? `@${botInfo.username}` : "Not verified"}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {botInfo?.first_name || "Run Test Connection (getMe)"}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <p className="text-xs font-semibold text-slate-400 uppercase">Bot ID</p>
              <p className="text-lg font-bold text-slate-900 dark:text-white mt-1 font-mono">
                {botInfo?.id || "—"}
              </p>
              <p className="text-xs text-slate-500 mt-1">Official Telegram Bot ID</p>
            </div>
          </div>

          {/* Credentials Form */}
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Key className="w-4 h-4 text-[#B26CFF]" />
                <h2 className="font-bold text-slate-900 dark:text-white text-sm">
                  BotFather Credentials
                </h2>
              </div>
              <span className="text-[11px] font-medium text-emerald-600 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> Encrypted at rest
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Telegram Bot Token (@BotFather)
                </label>
                <input
                  type="text"
                  value={botToken}
                  onChange={(e) => setBotToken(e.target.value)}
                  placeholder="123456789:ABCdefGHIjklMNOpqrsTUVwxyz"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono focus:ring-2 focus:ring-[#B26CFF] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Default Target Chat ID (for notifications/integrations)
                </label>
                <input
                  type="text"
                  value={defaultChatId}
                  onChange={(e) => setDefaultChatId(e.target.value)}
                  placeholder="e.g. 987654321 or -1001234567890"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono focus:ring-2 focus:ring-[#B26CFF] outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 bg-[#B26CFF] hover:bg-[#9b4dff] text-white rounded-xl text-xs font-semibold shadow-sm transition-all disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Encrypted Config"}
              </button>

              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testing}
                className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${testing ? "animate-spin" : ""}`} />
                {testing ? "Testing getMe..." : "Test Connection (getMe)"}
              </button>

              <button
                type="button"
                onClick={handlePollNow}
                disabled={polling}
                className="px-4 py-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all"
              >
                <Terminal className="w-3.5 h-3.5" />
                {polling ? "Polling..." : "Poll Updates (Local Dev)"}
              </button>
            </div>
          </form>

          {/* Webhook Configuration Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Webhook className="w-4 h-4 text-[#B26CFF]" />
              <h2 className="font-bold text-slate-900 dark:text-white text-sm">
                Webhook &amp; Bot Commands
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Webhook Endpoint URL (HTTPS required by Telegram)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    className="flex-1 px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(webhookUrl);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                    className="px-3 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-semibold flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Webhook Secret Token (X-Telegram-Bot-Api-Secret-Token)
                </label>
                <input
                  type="text"
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  placeholder="Auto-generated if left blank"
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={webhookBusy}
                onClick={() => handleWebhookAction("register")}
                className="px-4 py-2 bg-[#B26CFF] hover:bg-[#9b4dff] text-white rounded-xl text-xs font-semibold"
              >
                Register Webhook
              </button>
              <button
                type="button"
                disabled={webhookBusy}
                onClick={() => handleWebhookAction("commands")}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-semibold"
              >
                Sync Bot Commands (/start, /help)
              </button>
              <button
                type="button"
                disabled={webhookBusy}
                onClick={() => handleWebhookAction("info")}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-semibold"
              >
                Check Webhook Status
              </button>
              <button
                type="button"
                disabled={webhookBusy}
                onClick={() => handleWebhookAction("delete")}
                className="px-4 py-2 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-semibold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Webhook
              </button>
            </div>

            {webhookInfo && (
              <pre className="p-3 rounded-xl bg-slate-950 text-slate-200 text-xs overflow-x-auto">
                {JSON.stringify(webhookInfo, null, 2)}
              </pre>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
