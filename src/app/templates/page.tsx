"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import {
  Plus,
  FileCode2,
  Trash2,
  RefreshCw,
  Copy,
  CheckCircle2,
  Clock,
  XCircle,
  ExternalLink,
  Phone,
  ShieldCheck,
  AlertCircle,
  Smartphone,
  ChevronRight,
} from "lucide-react";

export default function TemplatesPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  // Create Modal & Preview State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [syncAlert, setSyncAlert] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Template Form Fields
  const [name, setName] = useState("");
  const [category, setCategory] = useState<"MARKETING" | "UTILITY" | "AUTHENTICATION">("UTILITY");
  const [language, setLanguage] = useState("en_US");
  const [headerType, setHeaderType] = useState<"NONE" | "TEXT" | "IMAGE">("TEXT");
  const [headerText, setHeaderText] = useState("");
  const [bodyText, setBodyText] = useState("Hi {{1}}, your order #{{2}} has been confirmed!");
  const [sampleVar1, setSampleVar1] = useState("John");
  const [sampleVar2, setSampleVar2] = useState("ORD-1029");
  const [footerText, setFooterText] = useState("Acme Store Notifications");
  const [buttonType, setButtonType] = useState<"NONE" | "QUICK_REPLY" | "URL" | "OTP">("QUICK_REPLY");
  const [btnText, setBtnText] = useState("Track Order");
  const [btnUrl, setBtnUrl] = useState("https://example.com/track");

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => {
        if (!res.ok) throw new Error("Unauthorized");
        return res.json();
      })
      .then((data) => {
        if (!data.user) router.push("/login");
        else setUser(data.user);
      })
      .catch(() => router.push("/login"));
  }, [router]);

  const loadTemplates = () => {
    setLoading(true);
    let url = "/api/templates";
    const params = new URLSearchParams();
    if (search) params.append("search", search);
    if (categoryFilter) params.append("category", categoryFilter);
    if (params.toString()) url += `?${params.toString()}`;

    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        setTemplates(data.templates || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    if (user) loadTemplates();
  }, [user, search, categoryFilter]);

  const handleSync = async (id: string) => {
    try {
      const res = await fetch(`/api/templates/${id}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setSyncAlert({ type: "error", message: data.error || "Failed to sync template status with Meta" });
      } else {
        setSyncAlert({
          type: "success",
          message: `Synced with Meta: Status is ${data.template?.status || "APPROVED"}${data.template?.rejectionReason ? ` (Reason: ${data.template.rejectionReason})` : ""}`,
        });
        setTimeout(() => setSyncAlert(null), 4000);
      }
    } catch (e: any) {
      setSyncAlert({ type: "error", message: e.message });
    }
    loadTemplates();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this template?")) return;
    await fetch(`/api/templates/${id}`, { method: "DELETE" });
    loadTemplates();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    // Build components array
    const components: any[] = [];
    if (headerType === "TEXT" && headerText) {
      components.push({ type: "HEADER", format: "TEXT", text: headerText });
    } else if (headerType === "IMAGE") {
      components.push({
        type: "HEADER",
        format: "IMAGE",
        example: { header_handle: ["https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=800"] },
      });
    }

    components.push({
      type: "BODY",
      text: bodyText,
      example: { body_text: [[sampleVar1, sampleVar2]] },
    });

    if (footerText) {
      components.push({ type: "FOOTER", text: footerText });
    }

    if (buttonType === "QUICK_REPLY" && btnText) {
      components.push({
        type: "BUTTONS",
        buttons: [{ type: "QUICK_REPLY", text: btnText }],
      });
    } else if (buttonType === "URL" && btnText && btnUrl) {
      components.push({
        type: "BUTTONS",
        buttons: [{ type: "URL", text: btnText, url: btnUrl }],
      });
    } else if (buttonType === "OTP" && category === "AUTHENTICATION") {
      components.push({
        type: "BUTTONS",
        buttons: [{ type: "OTP", otp_type: "COPY_CODE", text: "Copy Code" }],
      });
    }

    try {
      const res = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim().toLowerCase(),
          category,
          language,
          components,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create template");

      setIsModalOpen(false);
      setName("");
      loadTemplates();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Preview replacement computation
  const previewBody = bodyText
    .replace(/\{\{1\}\}/g, sampleVar1 || "{{1}}")
    .replace(/\{\{2\}\}/g, sampleVar2 || "{{2}}");

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      <Sidebar user={user} />

      <div className="flex-1 lg:pl-[var(--sidebar-w,240px)] flex flex-col min-w-0">
        <Header user={user} />

        <main className="flex-1 p-6 md:p-8 space-y-6 max-w-7xl mx-auto w-full">
          {/* Action Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                WhatsApp Template Management
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Design, preview, validate and synchronize Meta-approved message templates.
              </p>
            </div>

            <button
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-md shadow-emerald-600/20 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Template</span>
            </button>
          </div>

          {syncAlert && (
            <div
              className={`p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between animate-in fade-in ${
                syncAlert.type === "success"
                  ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                  : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
              }`}
            >
              <span>{syncAlert.message}</span>
              <button
                type="button"
                onClick={() => setSyncAlert(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold px-1"
              >
                ×
              </button>
            </div>
          )}

          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              placeholder="Search templates by name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="">All Categories</option>
              <option value="MARKETING">Marketing</option>
              <option value="UTILITY">Utility</option>
              <option value="AUTHENTICATION">Authentication</option>
            </select>
          </div>

          {/* Template Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {templates.map((tmpl) => {
              let comps: any[] = [];
              try {
                comps = JSON.parse(tmpl.componentsJson || "[]");
              } catch {}
              const bodyComp = comps.find((c) => c.type === "BODY")?.text || "";
              const headerComp = comps.find((c) => c.type === "HEADER")?.text || "";

              return (
                <div
                  key={tmpl.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between hover:border-emerald-500/50 transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {tmpl.category}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          tmpl.status === "APPROVED"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : tmpl.status === "PENDING"
                            ? "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                            : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                        }`}
                      >
                        {tmpl.status === "APPROVED" && <CheckCircle2 className="w-3 h-3 text-emerald-500" />}
                        {tmpl.status === "PENDING" && <Clock className="w-3 h-3 text-amber-500" />}
                        {tmpl.status === "REJECTED" && <XCircle className="w-3 h-3 text-rose-500" />}
                        {tmpl.status}
                      </span>
                    </div>

                    <div>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                        {tmpl.name}
                      </h3>
                      <p className="text-[11px] text-slate-400">Language: {tmpl.language}</p>
                    </div>

                    {/* Chat Bubble Miniature */}
                    <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60 text-xs border border-slate-200/50 dark:border-slate-700/50 font-sans space-y-1">
                      {headerComp && <p className="font-bold text-slate-800 dark:text-slate-200">{headerComp}</p>}
                      <p className="text-slate-600 dark:text-slate-300 line-clamp-3">{bodyComp}</p>
                    </div>
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                    <button
                      onClick={() => handleSync(tmpl.id)}
                      className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-1"
                      title="Sync status with Meta"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span className="text-[11px]">Sync</span>
                    </button>

                    <button
                      onClick={() => handleDelete(tmpl.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors"
                      title="Delete template"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {templates.length === 0 && !loading && (
            <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
              <FileCode2 className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-slate-700 dark:text-slate-300">
                No Templates Found
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Create your first WhatsApp Business message template to begin.
              </p>
            </div>
          )}
        </main>
      </div>

      {/* CREATE TEMPLATE MODAL WITH LIVE PHONE PREVIEW */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-5xl w-full max-h-[90vh] overflow-y-auto p-6 md:p-8 flex flex-col md:flex-row gap-8">
            {/* Left: Form Controls */}
            <form onSubmit={handleCreate} className="flex-1 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Create WhatsApp Template
                </h2>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="text-xs font-semibold text-slate-400 hover:text-slate-600"
                >
                  Cancel
                </button>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 text-xs">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Template Name (lowercase, numbers & underscores only)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. order_shipped_v2"
                  value={name}
                  onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e: any) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="UTILITY">Utility</option>
                    <option value="MARKETING">Marketing</option>
                    <option value="AUTHENTICATION">Authentication</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Language</label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="en_US">English (US)</option>
                    <option value="en_GB">English (UK)</option>
                    <option value="es_ES">Spanish (Spain)</option>
                    <option value="pt_BR">Portuguese (Brazil)</option>
                  </select>
                </div>
              </div>

              {/* Header Component */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-semibold">Header (Optional)</label>
                  <div className="flex gap-2 text-xs">
                    {(["NONE", "TEXT", "IMAGE"] as const).map((t) => (
                      <button
                        type="button"
                        key={t}
                        onClick={() => setHeaderType(t)}
                        className={`px-2 py-0.5 rounded-md ${
                          headerType === t
                            ? "bg-emerald-600 text-white font-bold"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                {headerType === "TEXT" && (
                  <input
                    type="text"
                    maxLength={60}
                    placeholder="Order Confirmed!"
                    value={headerText}
                    onChange={(e) => setHeaderText(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                  />
                )}
              </div>

              {/* Body Component */}
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>Body Text (Max 1024 chars)</span>
                  <span className="text-slate-400">{bodyText.length}/1024</span>
                </div>
                <textarea
                  rows={4}
                  required
                  maxLength={1024}
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  placeholder="Use {{1}}, {{2}} for variables"
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500 font-sans"
                />
              </div>

              {/* Sample Variables */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Sample Value for &#123;&#123;1&#125;&#125;
                  </label>
                  <input
                    type="text"
                    value={sampleVar1}
                    onChange={(e) => setSampleVar1(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Sample Value for &#123;&#123;2&#125;&#125;
                  </label>
                  <input
                    type="text"
                    value={sampleVar2}
                    onChange={(e) => setSampleVar2(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                  />
                </div>
              </div>

              {/* Footer */}
              <div>
                <label className="block text-xs font-semibold mb-1">Footer (Optional - Max 60 chars)</label>
                <input
                  type="text"
                  maxLength={60}
                  placeholder="Reply STOP to unsubscribe"
                  value={footerText}
                  onChange={(e) => setFooterText(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                />
              </div>

              {/* Buttons Component */}
              <div>
                <label className="block text-xs font-semibold mb-1">Interactive Buttons</label>
                <div className="flex gap-2 mb-2 text-xs">
                  {(["NONE", "QUICK_REPLY", "URL", "OTP"] as const).map((bt) => (
                    <button
                      type="button"
                      key={bt}
                      onClick={() => setButtonType(bt)}
                      className={`px-2.5 py-1 rounded-md ${
                        buttonType === bt
                          ? "bg-emerald-600 text-white font-bold"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                      }`}
                    >
                      {bt}
                    </button>
                  ))}
                </div>

                {buttonType === "QUICK_REPLY" && (
                  <input
                    type="text"
                    maxLength={25}
                    placeholder="Button Text (e.g. Track Order)"
                    value={btnText}
                    onChange={(e) => setBtnText(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                  />
                )}

                {buttonType === "URL" && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      maxLength={25}
                      placeholder="Button Title (e.g. Visit Website)"
                      value={btnText}
                      onChange={(e) => setBtnText(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                    />
                    <input
                      type="url"
                      placeholder="https://example.com"
                      value={btnUrl}
                      onChange={(e) => setBtnUrl(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-md transition-all disabled:opacity-50 mt-4"
              >
                {submitting ? "Submitting to Meta..." : "Submit Template for Approval"}
              </button>
            </form>

            {/* Right: LIVE WHATSAPP PHONE PREVIEW */}
            <div className="w-full md:w-80 flex flex-col items-center">
              <div className="text-center mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Smartphone className="w-4 h-4 text-emerald-600" />
                <span>Live WhatsApp Phone Preview</span>
              </div>

              {/* Phone Device Frame */}
              <div className="w-72 h-[480px] bg-slate-900 rounded-[36px] p-3 shadow-2xl border-4 border-slate-700 flex flex-col">
                {/* Speaker Notch */}
                <div className="w-24 h-4 bg-slate-800 rounded-full mx-auto mb-2" />

                {/* WhatsApp Screen */}
                <div className="flex-1 bg-[#efeae2] dark:bg-[#0b141a] rounded-[24px] p-3 flex flex-col justify-end overflow-hidden relative">
                  {/* WhatsApp Message Bubble */}
                  <div className="bg-white dark:bg-[#202c33] rounded-2xl rounded-bl-sm p-3 shadow-md max-w-full text-slate-900 dark:text-slate-100 text-xs space-y-1.5 animate-in fade-in">
                    {/* Header preview */}
                    {headerType === "TEXT" && headerText && (
                      <p className="font-bold text-xs text-slate-900 dark:text-white leading-tight">
                        {headerText}
                      </p>
                    )}
                    {headerType === "IMAGE" && (
                      <div className="w-full h-24 bg-slate-200 dark:bg-slate-700 rounded-lg flex items-center justify-center text-[10px] text-slate-400 font-semibold">
                        [Header Image Preview]
                      </div>
                    )}

                    {/* Body preview */}
                    <p className="leading-relaxed whitespace-pre-wrap text-[11px] text-slate-800 dark:text-slate-200">
                      {previewBody}
                    </p>

                    {/* Footer preview */}
                    {footerText && (
                      <p className="text-[9px] text-slate-400 dark:text-slate-500 pt-0.5">
                        {footerText}
                      </p>
                    )}

                    {/* Timestamp */}
                    <div className="text-[9px] text-slate-400 text-right">
                      12:45 PM
                    </div>
                  </div>

                  {/* Interactive Buttons Preview */}
                  {buttonType !== "NONE" && (
                    <div className="mt-1.5 space-y-1">
                      {buttonType === "QUICK_REPLY" && (
                        <div className="w-full py-2 bg-white dark:bg-[#202c33] rounded-xl text-center text-emerald-600 font-semibold text-xs shadow-sm">
                          {btnText || "Quick Reply"}
                        </div>
                      )}
                      {buttonType === "URL" && (
                        <div className="w-full py-2 bg-white dark:bg-[#202c33] rounded-xl text-center text-emerald-600 font-semibold text-xs shadow-sm flex items-center justify-center gap-1.5">
                          <ExternalLink className="w-3 h-3" />
                          <span>{btnText || "Visit Link"}</span>
                        </div>
                      )}
                      {buttonType === "OTP" && (
                        <div className="w-full py-2 bg-white dark:bg-[#202c33] rounded-xl text-center text-emerald-600 font-semibold text-xs shadow-sm flex items-center justify-center gap-1.5">
                          <Copy className="w-3 h-3" />
                          <span>Copy Code</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

