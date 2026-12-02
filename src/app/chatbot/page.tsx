"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { usePortalUser } from "@/lib/client-session";
import {
  Bot,
  Plus,
  Save,
  Send,
  CheckCircle2,
  AlertCircle,
  Trash2,
  ArrowRight,
  Layers,
  Sparkles,
} from "lucide-react";

const ACTION_TYPES = [
  "Send Text",
  "Send PDF",
  "Send Buttons",
  "Save Answer",
  "Forward to Admin",
] as const;

type ActionType = (typeof ACTION_TYPES)[number];

interface CanvasNode {
  id: string;
  type: "message" | "buttons" | "capture" | "handoff";
  title: string;
  trigger: string;
  condition: string;
  action: ActionType;
  data: {
    text?: string;
    pdfUrl?: string;
    buttons?: string[];
    saveField?: string;
  };
}

const FLOW_TEMPLATES: Array<{
  key: string;
  label: string;
  triggerType: "WELCOME" | "KEYWORD" | "DEFAULT_FALLBACK";
  triggerKeyword: string;
  nodes: CanvasNode[];
}> = [
  {
    key: "welcome",
    label: "Welcome Flow (/start)",
    triggerType: "WELCOME",
    triggerKeyword: "/start",
    nodes: [
      {
        id: "tpl_w1",
        type: "message",
        title: "Welcome Greeting",
        trigger: "/start",
        condition: "Always on first start",
        action: "Send Text",
        data: { text: "Welcome! Thanks for connecting with our Telegram bot. How can we help you today?" },
      },
      {
        id: "tpl_w2",
        type: "buttons",
        title: "Quick Start Menu",
        trigger: "After greeting",
        condition: "If user is new",
        action: "Send Buttons",
        data: { text: "Choose an option below:", buttons: ["Services", "Support", "Contact Us"] },
      },
    ],
  },
  {
    key: "keyword",
    label: "Keyword Auto-Reply",
    triggerType: "KEYWORD",
    triggerKeyword: "price, pricing, /price",
    nodes: [
      {
        id: "tpl_k1",
        type: "message",
        title: "Pricing Response",
        trigger: "Keyword: price",
        condition: "Message contains keyword",
        action: "Send Text",
        data: { text: "Our plans are 100% transparent. Reply 'brochure' to receive our PDF guide." },
      },
      {
        id: "tpl_k2",
        type: "message",
        title: "Brochure PDF",
        trigger: "Keyword: brochure",
        condition: "Optional follow-up",
        action: "Send PDF",
        data: { text: "Here is our latest brochure PDF.", pdfUrl: "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf" },
      },
    ],
  },
  {
    key: "buttons",
    label: "Button Menu Flow",
    triggerType: "KEYWORD",
    triggerKeyword: "/menu, menu",
    nodes: [
      {
        id: "tpl_b1",
        type: "buttons",
        title: "Interactive Menu",
        trigger: "/menu",
        condition: "Exact or partial match",
        action: "Send Buttons",
        data: { text: "Select a department to continue:", buttons: ["Sales", "Technical Help", "Billing"] },
      },
    ],
  },
  {
    key: "lead",
    label: "Lead Capture Flow",
    triggerType: "KEYWORD",
    triggerKeyword: "/apply, apply, lead",
    nodes: [
      {
        id: "tpl_l1",
        type: "capture",
        title: "Ask Name",
        trigger: "/apply",
        condition: "Step 1: Name missing",
        action: "Save Answer",
        data: { text: "Great! What is your full Name?", saveField: "name" },
      },
      {
        id: "tpl_l2",
        type: "capture",
        title: "Ask Phone",
        trigger: "After Name",
        condition: "Step 2: Phone missing",
        action: "Save Answer",
        data: { text: "Thanks! Please share your Phone Number.", saveField: "phone" },
      },
      {
        id: "tpl_l3",
        type: "capture",
        title: "Ask City",
        trigger: "After Phone",
        condition: "Step 3: City missing",
        action: "Save Answer",
        data: { text: "Which City are you located in?", saveField: "city" },
      },
      {
        id: "tpl_l4",
        type: "handoff",
        title: "Save & Notify Admin",
        trigger: "After City",
        condition: "All fields captured",
        action: "Forward to Admin",
        data: { text: "Thank you! Your details have been saved and forwarded to our team." },
      },
    ],
  },
  {
    key: "fallback",
    label: "Fallback Flow",
    triggerType: "DEFAULT_FALLBACK",
    triggerKeyword: "",
    nodes: [
      {
        id: "tpl_f1",
        type: "handoff",
        title: "Fallback & Admin Handoff",
        trigger: "Unmatched message",
        condition: "No keyword matched",
        action: "Forward to Admin",
        data: { text: "Thanks for your message! Our team has received it and will reply shortly." },
      },
    ],
  },
];

export default function ChatbotPage() {
  const { user } = usePortalUser();
  const [flows, setFlows] = useState<any[]>([]);
  const [activeFlow, setActiveFlow] = useState<any>(null);
  const [flowName, setFlowName] = useState("");
  const [triggerType, setTriggerType] = useState("WELCOME");
  const [triggerKeyword, setTriggerKeyword] = useState("");
  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingTg, setTestingTg] = useState(false);
  const [activeBotMode, setActiveBotMode] = useState<"STANDARD" | "RESTAURANT" | "APPOINTMENT" | "RESEARCH">("STANDARD");
  const [savingBotMode, setSavingBotMode] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const normalizeNode = (n: any, idx: number): CanvasNode => ({
    id: n.id || `node_${Date.now()}_${idx}`,
    type: n.type || "message",
    title: n.title || `Step ${idx + 1}`,
    trigger: n.trigger || "On previous step",
    condition: n.condition || "Always",
    action: n.action || (n.type === "buttons" ? "Send Buttons" : n.type === "handoff" ? "Forward to Admin" : "Send Text"),
    data: {
      text: n.data?.text || n.data?.message || "",
      pdfUrl: n.data?.pdfUrl || "",
      buttons: Array.isArray(n.data?.buttons)
        ? n.data.buttons.map((b: any) => (typeof b === "string" ? b : b.label || b.text || "")).filter(Boolean)
        : [],
      saveField: n.data?.saveField || "",
    },
  });

  const selectFlow = (flow: any) => {
    setActiveFlow(flow);
    setFlowName(flow.name || "");
    setTriggerType(flow.triggerType || "KEYWORD");
    setTriggerKeyword(flow.triggerKeyword || "");
    try {
      const parsed = JSON.parse(flow.nodesJson || "[]");
      setNodes(Array.isArray(parsed) ? parsed.map(normalizeNode) : []);
    } catch {
      setNodes([]);
    }
  };

  const loadFlows = async (selectId?: string) => {
    try {
      const res = await fetch("/api/chatbot");
      const data = await res.json();
      const list = (data.flows || []).filter((f: any) => f.triggerType !== "ACTIVE_BOT_MODE");
      setFlows(list);
      if (list.length > 0) {
        const target = selectId ? list.find((f: any) => f.id === selectId) || list[0] : list[0];
        selectFlow(target);
      } else {
        setActiveFlow(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadFlows();
      fetch("/api/chatbot/active-mode")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.mode) setActiveBotMode(d.mode);
        })
        .catch(() => {});
    }
  }, [user]);

  const handleSaveBotMode = async () => {
    setSavingBotMode(true);
    setBanner(null);
    try {
      const res = await fetch("/api/chatbot/active-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: activeBotMode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to activate bot mode");
      const labels: Record<string, string> = {
        STANDARD: "Standard Custom Flow Builder",
        RESTAURANT: "Restaurant Menu, Cart & Online Pay Bot",
        APPOINTMENT: "Appointment Booking Bot",
        RESEARCH: "Research & Data Gathering Bot",
      };
      setBanner({
        type: "success",
        text: `Live Telegram Bot updated! Active mode: ${labels[activeBotMode] || activeBotMode}`,
      });
    } catch (err: any) {
      setBanner({ type: "error", text: err.message || "Failed to save bot mode" });
    } finally {
      setSavingBotMode(false);
    }
  };

  const handleApplyTemplate = async (tpl: (typeof FLOW_TEMPLATES)[number]) => {
    setBanner(null);
    const res = await fetch("/api/chatbot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: tpl.label,
        triggerType: tpl.triggerType,
        triggerKeyword: tpl.triggerKeyword || null,
        isPublished: true,
        nodes: tpl.nodes,
      }),
    });
    const data = await res.json();
    if (res.ok && data.flow) {
      setBanner({ type: "success", text: `Created "${tpl.label}" from template!` });
      await loadFlows(data.flow.id);
    }
  };

  const handleSaveFlow = async () => {
    if (!activeFlow) return;
    setSaving(true);
    setBanner(null);
    try {
      const res = await fetch("/api/chatbot", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeFlow.id,
          name: flowName,
          triggerType,
          triggerKeyword: triggerType === "KEYWORD" ? triggerKeyword : null,
          nodes,
          isPublished: true,
        }),
      });
      if (res.ok) {
        setBanner({ type: "success", text: "Flow saved and published live to Telegram!" });
        await loadFlows(activeFlow.id);
      } else {
        setBanner({ type: "error", text: "Failed to save flow." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFlow = async (id: string) => {
    await fetch(`/api/chatbot?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await loadFlows();
  };

  const handleTestInTelegram = async () => {
    setTestingTg(true);
    setBanner(null);
    try {
      const cRes = await fetch("/api/contacts");
      const cData = await cRes.json();
      const connected = (cData.contacts || []).find((c: any) => c.telegramChatId);
      if (!connected) {
        setBanner({
          type: "error",
          text: "No connected Telegram subscriber found. Send /start to your bot first.",
        });
        return;
      }

      const textParts = nodes.map((n) => n.data?.text).filter(Boolean);
      const btnNode = nodes.find((n) => (n.data?.buttons || []).length > 0);
      const buttons = btnNode?.data?.buttons?.length
        ? [btnNode.data.buttons.map((b) => ({ text: b, callback_data: b.slice(0, 64) }))]
        : undefined;

      const res = await fetch("/api/telegram/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: connected.id,
          type: buttons ? "INTERACTIVE" : "TEXT",
          text: `[Test: ${flowName}]\n\n${textParts.join("\n\n") || "Bot flow test message"}`,
          buttons,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setBanner({ type: "success", text: `Test sent to ${connected.name} on Telegram!` });
      } else {
        setBanner({ type: "error", text: data.error || "Failed to send Telegram test." });
      }
    } finally {
      setTestingTg(false);
    }
  };

  const addNodeWithAction = (action: ActionType) => {
    const newNode: CanvasNode = {
      id: `node_${Date.now()}`,
      type: action === "Send Buttons" ? "buttons" : action === "Save Answer" ? "capture" : action === "Forward to Admin" ? "handoff" : "message",
      title: action,
      trigger: triggerType === "WELCOME" ? "/start" : triggerKeyword || "Inbound message",
      condition: "Always",
      action,
      data: {
        text:
          action === "Send PDF"
            ? "Here is your requested PDF document."
            : action === "Save Answer"
            ? "Please enter your answer:"
            : action === "Forward to Admin"
            ? "Connecting you to our team..."
            : "Hello! How can I help you?",
        buttons: action === "Send Buttons" ? ["Option 1", "Option 2"] : [],
        pdfUrl: "",
        saveField: action === "Save Answer" ? "answer" : "",
      },
    };
    setNodes([...nodes, newNode]);
  };

  const updateNode = (id: string, patch: Partial<CanvasNode>) => {
    setNodes(nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      <Sidebar user={user} />

      <div className="flex-1 lg:pl-[var(--sidebar-w,240px)] flex flex-col min-w-0">
        <Header user={user} />

        <main className="flex-1 p-6 space-y-5 max-w-7xl mx-auto w-full">
          {/* Top Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                <Bot className="w-6 h-6 text-[#B26CFF]" />
                Chatbot Flow Canvas
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Build Trigger → Condition → Action flows using Telegram templates.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/bot-studio"
                className="px-4 py-2 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 hover:border-[#B26CFF] text-[#7c3aed] dark:text-[#B26CFF] rounded-xl text-xs font-semibold flex items-center gap-1.5"
              >
                Multi-Bot Studio (Restaurant, Booking, Research)
              </Link>
              <button
                type="button"
                disabled={testingTg || !activeFlow}
                onClick={handleTestInTelegram}
                className="px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#B26CFF] text-slate-800 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5 text-[#B26CFF]" />
                {testingTg ? "Sending..." : "Test in Telegram"}
              </button>
              <button
                type="button"
                disabled={saving || !activeFlow}
                onClick={handleSaveFlow}
                className="px-4 py-2 bg-[#B26CFF] hover:bg-[#9b4dff] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? "Saving..." : "Save Flow"}
              </button>
            </div>
          </div>

          {banner && (
            <div
              className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                banner.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                  : "bg-rose-50 border-rose-200 text-rose-700"
              }`}
            >
              {banner.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              <span>{banner.text}</span>
            </div>
          )}

          {/* Existing Specialized Bots Section (Reflects on Live Telegram Bot when saved) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Bot className="w-4 h-4 text-[#B26CFF]" />
                  Existing Bots — Active Telegram Bot Mode
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select a bot below and click <strong>Save &amp; Activate on Telegram</strong>. Your live Telegram bot will immediately respond with that bot&apos;s behavior.
                </p>
              </div>
              <button
                type="button"
                disabled={savingBotMode}
                onClick={handleSaveBotMode}
                className="px-4 py-2 rounded-xl bg-[#B26CFF] hover:bg-[#9b4dff] disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                {savingBotMode ? "Activating..." : "Save & Activate on Telegram"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {[
                {
                  id: "STANDARD",
                  title: "Custom Canvas Flows",
                  desc: "Use your published Trigger → Action flows below.",
                },
                {
                  id: "RESTAURANT",
                  title: "🍽️ Restaurant Order Bot",
                  desc: "Shows menu & prices, multi-dish cart & online checkout link.",
                },
                {
                  id: "APPOINTMENT",
                  title: "📅 Appointment Booking Bot",
                  desc: "Lets subscribers pick service, date & time slot in Telegram.",
                },
                {
                  id: "RESEARCH",
                  title: "📊 Research & Data Bot",
                  desc: "Asks structured questions & saves research summaries.",
                },
              ].map((b) => {
                const selected = activeBotMode === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setActiveBotMode(b.id as any)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      selected
                        ? "border-[#B26CFF] bg-purple-50/70 dark:bg-purple-950/30 ring-1 ring-[#B26CFF]"
                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{b.title}</span>
                      {selected && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#B26CFF] text-white">
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">{b.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Nodes & Templates Panel */}
            <div className="lg:col-span-4 space-y-4">
              {/* 5 Templates */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#B26CFF]" />
                  5 Ready-to-Use Templates
                </p>
                <div className="space-y-1.5">
                  {FLOW_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() => handleApplyTemplate(tpl)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#B26CFF] hover:bg-purple-50/50 dark:hover:bg-purple-950/30 text-left text-xs font-semibold flex items-center justify-between transition-all"
                    >
                      <span>{tpl.label}</span>
                      <Plus className="w-3.5 h-3.5 text-[#B26CFF]" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Action Nodes Palette */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#B26CFF]" />
                  Add Action Node
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {ACTION_TYPES.map((act) => (
                    <button
                      key={act}
                      type="button"
                      disabled={!activeFlow}
                      onClick={() => addNodeWithAction(act)}
                      className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-purple-50 dark:hover:bg-purple-950/40 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-left flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Plus className="w-3 h-3 text-[#B26CFF]" />
                      {act}
                    </button>
                  ))}
                </div>
              </div>

              {/* Saved Flows List */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Saved Flows</p>
                {loading ? (
                  <p className="text-xs text-slate-400">Loading...</p>
                ) : (
                  flows.map((f) => (
                    <div
                      key={f.id}
                      onClick={() => selectFlow(f)}
                      className={`p-2.5 rounded-xl border cursor-pointer flex items-center justify-between text-xs ${
                        activeFlow?.id === f.id
                          ? "bg-[#B26CFF]/10 border-[#B26CFF] text-[#B26CFF] font-semibold"
                          : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <span className="truncate">{f.name}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteFlow(f.id);
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Main Visual Canvas */}
            <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
              {activeFlow ? (
                <>
                  {/* Flow Trigger Header */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <input
                      type="text"
                      value={flowName}
                      onChange={(e) => setFlowName(e.target.value)}
                      placeholder="Flow Name"
                      className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold"
                    />
                    <select
                      value={triggerType}
                      onChange={(e) => setTriggerType(e.target.value)}
                      className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                    >
                      <option value="WELCOME">WELCOME (/start)</option>
                      <option value="KEYWORD">KEYWORD / COMMAND</option>
                      <option value="DEFAULT_FALLBACK">FALLBACK</option>
                    </select>
                    <input
                      type="text"
                      disabled={triggerType !== "KEYWORD"}
                      value={triggerKeyword}
                      onChange={(e) => setTriggerKeyword(e.target.value)}
                      placeholder={triggerType === "KEYWORD" ? "Keywords (e.g. price, /menu)" : "Auto-triggered"}
                      className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs disabled:opacity-50"
                    />
                  </div>

                  {/* Nodes Canvas */}
                  <div className="space-y-4">
                    {nodes.map((node, idx) => (
                      <div
                        key={node.id}
                        className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#B26CFF]">
                            Node {idx + 1}: {node.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => setNodes(nodes.filter((n) => n.id !== node.id))}
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Trigger -> Condition -> Action row */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                              Trigger
                            </label>
                            <input
                              type="text"
                              value={node.trigger}
                              onChange={(e) => updateNode(node.id, { trigger: e.target.value })}
                              className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                              Condition
                            </label>
                            <input
                              type="text"
                              value={node.condition}
                              onChange={(e) => updateNode(node.id, { condition: e.target.value })}
                              className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                              Action
                            </label>
                            <select
                              value={node.action}
                              onChange={(e) => updateNode(node.id, { action: e.target.value as ActionType })}
                              className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-[#B26CFF]"
                            >
                              {ACTION_TYPES.map((a) => (
                                <option key={a} value={a}>
                                  {a}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Action Payload */}
                        <textarea
                          rows={2}
                          value={node.data.text || ""}
                          onChange={(e) => updateNode(node.id, { data: { ...node.data, text: e.target.value } })}
                          placeholder="Message text..."
                          className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                        />

                        {node.action === "Send PDF" && (
                          <input
                            type="url"
                            value={node.data.pdfUrl || ""}
                            onChange={(e) => updateNode(node.id, { data: { ...node.data, pdfUrl: e.target.value } })}
                            placeholder="PDF URL..."
                            className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                          />
                        )}

                        {node.action === "Send Buttons" && (
                          <input
                            type="text"
                            value={(node.data.buttons || []).join(", ")}
                            onChange={(e) =>
                              updateNode(node.id, {
                                data: {
                                  ...node.data,
                                  buttons: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                                },
                              })
                            }
                            placeholder="Comma-separated buttons (e.g. Sales, Support)"
                            className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                          />
                        )}

                        {idx < nodes.length - 1 && (
                          <div className="flex justify-center pt-1 text-slate-300">
                            <ArrowRight className="w-4 h-4 rotate-90" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="py-16 text-center text-xs text-slate-400">
                  Select a template from the left panel to start building your Telegram bot flow.
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
