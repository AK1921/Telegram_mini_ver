"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { usePortalUser } from "@/lib/client-session";
import { Plug, Key, Plus, Copy, Trash2, CheckCircle2, AlertCircle, Terminal, Eye, EyeOff } from "lucide-react";

export default function IntegrationsPage() {
  const { user } = usePortalUser();
  const [keys, setKeys] = useState<any[]>([]);
  const [subscribers, setSubscribers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [defaultChatId, setDefaultChatId] = useState("");
  const [testTargetChatId, setTestTargetChatId] = useState("");
  const [createdKey, setCreatedKey] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [revealedKeyIds, setRevealedKeyIds] = useState<Record<string, boolean>>({});

  // Live Test Integration state
  const [testApiKey, setTestApiKey] = useState("");
  const [testTitle, setTestTitle] = useState("ResumeForge Application");
  const [testMessage, setTestMessage] = useState("Applied to Acme Corp as Senior Engineer.");
  const [testSending, setTestSending] = useState(false);
  const [testOutput, setTestOutput] = useState<string>("");

  useEffect(() => {
    if (user) loadKeys();
  }, [user]);

  const loadKeys = async () => {
    try {
      const [kRes, cRes] = await Promise.all([
        fetch("/api/integrations/keys"),
        fetch("/api/contacts"),
      ]);
      if (kRes.ok) {
        const data = await kRes.json();
        setKeys(data.keys || []);
      }
      if (cRes.ok) {
        const cData = await cRes.json();
        const connected = (cData.contacts || []).filter((c: any) => c.telegramChatId);
        setSubscribers(connected);
        if (connected.length > 0 && !testTargetChatId) {
          setTestTargetChatId(connected[0].telegramChatId);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setCreatedKey("");
    const res = await fetch("/api/integrations/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, defaultChatId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to create API key");
      return;
    }
    setCreatedKey(data.apiKey);
    setTestApiKey(data.apiKey);
    setName("");
    setDefaultChatId("");
    loadKeys();
  };

  const handleTestNotify = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestSending(true);
    setTestOutput("");
    try {
      const res = await fetch("/api/integrations/notify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${testApiKey.trim()}`,
        },
        body: JSON.stringify({
          chatId: testTargetChatId || undefined,
          source: "PortalTester",
          title: testTitle,
          message: testMessage,
          metadata: { Environment: "Live", Timestamp: new Date().toLocaleTimeString() },
        }),
      });
      const data = await res.json();
      setTestOutput(JSON.stringify(data, null, 2));
    } finally {
      setTestSending(false);
    }
  };

  const handleRevoke = async (id: string) => {
    await fetch(`/api/integrations/keys?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    loadKeys();
  };

  const handleRegenerate = async (k: any) => {
    setError("");
    setCreatedKey("");
    await fetch(`/api/integrations/keys?id=${encodeURIComponent(k.id)}`, { method: "DELETE" });
    const res = await fetch("/api/integrations/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: k.name, defaultChatId: k.defaultChatId || "" }),
    });
    const data = await res.json();
    if (res.ok && data.apiKey) {
      setCreatedKey(data.apiKey);
      setTestApiKey(data.apiKey);
    }
    loadKeys();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="w-8 h-8 border-4 border-[#B26CFF] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <Sidebar user={user} />
      <div className="flex-1 lg:pl-[var(--sidebar-w,240px)] flex flex-col min-w-0">
        <Header user={user} />

        <main className="p-6 max-w-5xl w-full mx-auto space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Plug className="w-6 h-6 text-[#B26CFF]" />
              External Integrations API
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Connect external projects (e.g. ResumeForge, CI/CD, webhooks) to send structured alerts and PDF attachments to Telegram.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          )}

          {createdKey && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4" />
                <span>API Key Created — Copy it now (it will not be shown again)</span>
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 p-2.5 rounded-lg bg-slate-950 text-emerald-300 text-xs font-mono break-all">
                  {createdKey}
                </code>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(createdKey);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="px-3 py-2 bg-emerald-600 text-white rounded-lg text-xs font-semibold flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          )}

          {user?.role === "OWNER" && (
            <form
              onSubmit={handleCreate}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
            >
              <h2 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Key className="w-4 h-4 text-[#B26CFF]" />
                Generate Integration API Key
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Project Name (e.g. ResumeForge)"
                  className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
                <select
                  value={defaultChatId}
                  onChange={(e) => setDefaultChatId(e.target.value)}
                  className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                >
                  <option value="">Auto-select Connected Subscriber</option>
                  {subscribers.map((s) => (
                    <option key={s.id} value={s.telegramChatId}>
                      {s.name} ({s.phoneNumber})
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-[#B26CFF] hover:bg-[#9b4dff] text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" /> Create API Key
                </button>
              </div>
            </form>
          )}

          {/* Active Keys List */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 font-bold text-sm text-slate-900 dark:text-white">
              Registered Integration Keys
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {keys.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">No integration API keys created yet.</p>
              ) : (
                keys.map((k) => {
                  const isRevealed = revealedKeyIds[k.id] !== false;
                  const fullKey = k.apiKey || "";
                  return (
                    <div key={k.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-slate-900 dark:text-white">{k.name}</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                            ACTIVE
                          </span>
                        </div>
                        {fullKey ? (
                          <p className="text-xs text-slate-700 dark:text-slate-200 font-mono mt-1.5 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg inline-block break-all">
                            {isRevealed ? fullKey : k.keyPrefix + "••••••••••••"}
                          </p>
                        ) : (
                          <p className="text-xs text-amber-600 font-mono mt-1">
                            {k.keyPrefix} (Legacy key — click Regenerate to get a copyable key)
                          </p>
                        )}
                        <p className="text-[11px] text-slate-400 mt-1">
                          Default Subscriber: {k.defaultChatId || "Auto-select connected subscriber"}
                        </p>
                      </div>
                      {user?.role === "OWNER" && (
                        <div className="flex items-center gap-2 flex-shrink-0">
                          {fullKey ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedKeyIds((prev) => ({ ...prev, [k.id]: !isRevealed }))
                                }
                                title={isRevealed ? "Hide key" : "Show key"}
                                className="px-2.5 py-1.5 text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1"
                              >
                                {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                {isRevealed ? "Hide" : "Show"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(fullKey);
                                  setTestApiKey(fullKey);
                                  setCopiedKeyId(k.id);
                                  setTimeout(() => setCopiedKeyId(null), 1500);
                                }}
                                className="px-2.5 py-1.5 text-xs font-semibold bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 rounded-lg flex items-center gap-1"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                {copiedKeyId === k.id ? "Copied!" : "Copy"}
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRegenerate(k)}
                              className="px-2.5 py-1.5 text-xs font-semibold bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-lg"
                            >
                              Regenerate
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRevoke(k.id)}
                            className="px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Live Test Sender */}
          <form
            onSubmit={handleTestNotify}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
          >
            <h2 className="font-bold text-sm text-slate-900 dark:text-white">
              Test External Integration Live
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select
                value={testTargetChatId}
                onChange={(e) => setTestTargetChatId(e.target.value)}
                className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
              >
                <option value="">Auto-pick Connected Subscriber</option>
                {subscribers.map((s) => (
                  <option key={s.id} value={s.telegramChatId}>
                    {s.name} ({s.phoneNumber})
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={testApiKey}
                onChange={(e) => setTestApiKey(e.target.value)}
                placeholder="Paste tg_live_... API Key"
                className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono"
              />
              <input
                type="text"
                required
                value={testTitle}
                onChange={(e) => setTestTitle(e.target.value)}
                placeholder="Alert Title"
                className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
              />
              <input
                type="text"
                required
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                placeholder="Alert Message"
                className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={testSending}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold"
            >
              {testSending ? "Sending..." : "Send Test Notification to Telegram"}
            </button>
            {testOutput && (
              <pre className="p-3 rounded-xl bg-slate-950 text-emerald-300 text-xs overflow-x-auto">
                {testOutput}
              </pre>
            )}
          </form>

          {/* API Usage Guide */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
              <Terminal className="w-4 h-4 text-[#B26CFF]" />
              <span>POST /api/integrations/notify — Payload Specification</span>
            </div>
            <pre className="p-4 rounded-xl bg-slate-950 text-slate-200 text-xs overflow-x-auto leading-relaxed">
{`curl -X POST https://your-portal/api/integrations/notify \\
  -H "Authorization: Bearer tg_live_YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "idempotencyKey": "job-app-2026-001",
    "source": "ResumeForge",
    "title": "Application Submitted",
    "message": "Applied successfully with tailored resume.",
    "metadata": {
      "Company": "Acme Corp",
      "Role": "Senior Software Engineer",
      "Status": "Submitted"
    },
    "fileName": "resume.pdf",
    "documentBase64": "<base64-encoded-pdf>"
  }'`}
            </pre>
          </div>
        </main>
      </div>
    </div>
  );
}

