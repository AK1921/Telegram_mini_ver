"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { usePortalUser } from "@/lib/client-session";
import {
  MessageSquare,
  Send,
  AlertCircle,
  User,
  CheckCheck,
  Sparkles,
  RefreshCw,
  FileText,
  Paperclip,
  Forward,
  Trash2,
  Smile,
  X,
  ChevronDown,
  Reply,
  Pencil,
  Bell,
  Phone,
  Video,
} from "lucide-react";
import {
  playNotificationSound,
  requestNotificationPermission,
  showBrowserNotification,
} from "@/lib/notifications/push-sound";

const QUICK_EMOJIS = ["👍", "❤️", "😂", "🔥", "✅"];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function InboxPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastConvTimestampRef = useRef<string>("");

  const { user } = usePortalUser();
  const [conversations, setConversations] = useState<any[]>([]);
  const [convSearch, setConvSearch] = useState("");
  const [activeConv, setActiveConv] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [inputText, setInputText] = useState("");
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [chatAlert, setChatAlert] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Bubble dropdown, react, reply, edit, forward state
  const [openMenuMsgId, setOpenMenuMsgId] = useState<string | null>(null);
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<string | null>(null);
  const [replyToMsg, setReplyToMsg] = useState<any>(null);
  const [editingMsg, setEditingMsg] = useState<any>(null);
  const [editText, setEditText] = useState("");
  const [showStickerTray, setShowStickerTray] = useState(false);
  const [forwardMsg, setForwardMsg] = useState<any>(null);
  const [forwardTargetId, setForwardTargetId] = useState("");
  const [forwarding, setForwarding] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setPushEnabled(Notification.permission === "granted");
    }
  }, []);

  const handleEnablePush = async () => {
    const perm = await requestNotificationPermission();
    setPushEnabled(perm === "granted");
    playNotificationSound("inbound");
  };

  const loadConversations = async (autoSelectFirst = false) => {
    try {
      const res = await fetch("/api/conversations");
      const data = await res.json();
      const list = data.conversations || [];
      if (list.length > 0) {
        const latest = list[0];
        const latestTs = `${latest.id}:${latest.lastInboundAt || latest.lastMessageAt}`;
        if (lastConvTimestampRef.current && latestTs !== lastConvTimestampRef.current && latest.unreadCount > 0) {
          playNotificationSound("inbound");
          showBrowserNotification(`Telegram: ${latest.contactName}`, latest.lastMessage || "New message");
        }
        lastConvTimestampRef.current = latestTs;
      }
      setConversations(list);
      if (autoSelectFirst && list.length > 0 && !activeConv) {
        selectConversation(list[0]);
      }
    } finally {
      setLoading(false);
    }
  };

  const selectConversation = async (conv: any) => {
    setActiveConv(conv);
    const res = await fetch(`/api/conversations/${conv.id}/messages`);
    const data = await res.json();
    setMessages(data.messages || []);
    if (data.conversation) {
      setActiveConv(data.conversation);
    }
  };

  // Real-time auto-refresh every 2.5s
  useEffect(() => {
    if (!user) return;
    loadConversations(false);
    const interval = setInterval(() => {
      loadConversations(false);
      if (activeConv?.id) {
        fetch(`/api/conversations/${activeConv.id}/messages`)
          .then((r) => r.json())
          .then((d) => {
            if (d.messages) setMessages(d.messages);
          })
          .catch(() => {});
      }
    }, 2500);
    return () => clearInterval(interval);
  }, [user, activeConv?.id]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!inputText.trim() && !attachedFile) || !activeConv || sending) return;

    setSending(true);
    setChatAlert(null);
    try {
      let fileBase64: string | undefined;
      let fileName: string | undefined;
      let mimeType: string | undefined;

      if (attachedFile) {
        fileBase64 = await fileToBase64(attachedFile);
        fileName = attachedFile.name;
        mimeType = attachedFile.type || "application/octet-stream";
      }

      const res = await fetch("/api/telegram/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: activeConv.contactId,
          type: attachedFile ? "DOCUMENT" : "TEXT",
          text: inputText,
          fileBase64,
          fileName,
          mimeType,
          replyToMessageId: replyToMsg?.telegramMessageId || undefined,
          replyToBody: replyToMsg?.body || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || (data.sendResult && !data.sendResult.success)) {
        const errorMsg = data.sendResult?.errorReason || data.error || "Failed to send Telegram message";
        setChatAlert({ type: "error", message: errorMsg });
      } else {
        setChatAlert({ type: "success", message: "Delivered via Telegram!" });
        playNotificationSound("outbound");
        setInputText("");
        setAttachedFile(null);
        setReplyToMsg(null);
        await selectConversation(activeConv);
        await loadConversations();
        setTimeout(() => setChatAlert(null), 2500);
      }
    } catch (err: any) {
      setChatAlert({ type: "error", message: err.message });
    } finally {
      setSending(false);
    }
  };

  const handleReact = async (messageId: string, emoji: string) => {
    setReactionPickerMsgId(null);
    setOpenMenuMsgId(null);
    const res = await fetch("/api/telegram/messages/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "react", messageId, emoji }),
    });
    if (res.ok && activeConv) {
      await selectConversation(activeConv);
    }
  };

  const handleDelete = async (messageId: string) => {
    setOpenMenuMsgId(null);
    const res = await fetch("/api/telegram/messages/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", messageId }),
    });
    if (res.ok && activeConv) {
      await selectConversation(activeConv);
      await loadConversations();
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMsg || !editText.trim()) return;
    const res = await fetch("/api/telegram/messages/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "edit", messageId: editingMsg.id, newText: editText }),
    });
    const data = await res.json();
    if (!res.ok) {
      setChatAlert({ type: "error", message: data.error || "Edit failed" });
    } else {
      setEditingMsg(null);
      setEditText("");
      if (activeConv) await selectConversation(activeConv);
    }
  };

  const handleForwardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forwardMsg || !forwardTargetId) return;
    setForwarding(true);
    try {
      const res = await fetch("/api/telegram/messages/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "forward",
          messageId: forwardMsg.id,
          targetContactId: forwardTargetId,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setChatAlert({ type: "error", message: data.error || "Forward failed" });
      } else {
        setChatAlert({ type: "success", message: "Message forwarded!" });
        setForwardMsg(null);
        setForwardTargetId("");
        await loadConversations();
      }
    } finally {
      setForwarding(false);
    }
  };

  const handleSimulateInbound = async () => {
    if (!activeConv || simulating) return;
    setSimulating(true);
    try {
      const sampleReplies = ["/start", "Can you send me the latest resume PDF?", "Thanks! Looks good.", "/help"];
      const randomReply = sampleReplies[Math.floor(Math.random() * sampleReplies.length)];
      await fetch(`/api/conversations/${activeConv.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: randomReply }),
      });
      await selectConversation(activeConv);
      await loadConversations();
    } finally {
      setSimulating(false);
    }
  };

  const handleStartInboxCall = async (mode: "VOICE" | "VIDEO") => {
    if (!activeConv) return;
    const contactId = activeConv.contactId || activeConv.contact?.id;
    const contactName = activeConv.contact?.name || activeConv.contactName || "Telegram Subscriber";
    if (!contactId) return;

    const roomId = `call-${contactId.slice(-6)}-${Date.now().toString().slice(-4)}`;
    const envPublicUrl = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
    const origin = envPublicUrl.startsWith("https://")
      ? envPublicUrl
      : typeof window !== "undefined"
      ? window.location.origin
      : envPublicUrl;
    const callUrl = `${origin}/call/${roomId}?mode=${mode}&name=${encodeURIComponent(contactName)}&contactId=${encodeURIComponent(contactId)}`;
    const subscriberUrl = `${callUrl}&role=subscriber`;
    const isHttps = origin.startsWith("https://");
    const botUsername = user?.organization?.telegramConfig?.botUsername;
    const callText =
      mode === "VIDEO"
        ? `📹 Incoming Video Call from ${user?.name || "Portal"}\nJoin here: ${subscriberUrl}`
        : `📞 Incoming Voice Call from ${user?.name || "Portal"}\nJoin here: ${subscriberUrl}`;

    const buttons = isHttps
      ? [[{ text: mode === "VIDEO" ? "📹 Answer Video Call" : "📞 Answer Voice Call", url: subscriberUrl }]]
      : botUsername
      ? [[{ text: mode === "VIDEO" ? "📹 Answer Video Call" : "📞 Answer Voice Call", url: `https://t.me/${botUsername}?start=call_${roomId}` }]]
      : undefined;

    await fetch("/api/telegram/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contactId,
        type: buttons ? "INTERACTIVE" : "TEXT",
        text: callText,
        buttons,
      }),
    }).catch(() => {});

    await fetch("/api/calls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contactId,
        direction: "OUTBOUND",
        durationSeconds: 0,
        status: "INITIATED",
        notes: `${mode} call started from Shared Inbox (${roomId})`,
      }),
    }).catch(() => {});

    router.push(`/call/${roomId}?mode=${mode}&name=${encodeURIComponent(contactName)}&contactId=${encodeURIComponent(contactId)}`);
  };

  const telegramRecipients = conversations.filter((c) => c.telegramChatId || !String(c.contactPhone || "").startsWith("+"));

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Loading Telegram Shared Inbox...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      <Sidebar user={user} />

      <div className="flex-1 lg:pl-[var(--sidebar-w,240px)] flex flex-col min-w-0 h-[100dvh]">
        <Header user={user} />

        <div className="flex-1 flex overflow-hidden">
          {/* Conversation List (full width on mobile when no active chat) */}
          <div
            className={`w-full md:w-80 lg:w-96 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex-col shrink-0 ${
              activeConv ? "hidden md:flex" : "flex"
            }`}
          >
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  Telegram Shared Inbox
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 px-1.5 py-0.5 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Live
                  </span>
                </h2>
                <p className="text-[11px] text-slate-400">Auto-syncing incoming messages</p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={handleEnablePush}
                  title={pushEnabled ? "Desktop push alerts enabled" : "Enable desktop push & sound alerts"}
                  className={`p-1.5 rounded-lg transition-colors ${
                    pushEnabled
                      ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40"
                      : "text-slate-400 hover:text-[#B26CFF] hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <Bell className="w-4 h-4" />
                </button>
                <button
                  onClick={() => loadConversations()}
                  title="Refresh list"
                  className="p-1.5 text-slate-400 hover:text-[#B26CFF] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
              <input
                type="text"
                value={convSearch}
                onChange={(e) => setConvSearch(e.target.value)}
                placeholder="Search subscribers..."
                className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-[#B26CFF]"
              />
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
              {loading ? (
                <div className="p-6 text-xs text-slate-500">Loading conversations...</div>
              ) : conversations.length === 0 ? (
                <div className="p-6 text-xs text-slate-500">
                  No conversations yet. Send /start to your bot in Telegram — it will appear here automatically.
                </div>
              ) : (
                conversations
                  .filter((c) => {
                    const q = convSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      String(c.contactName || "").toLowerCase().includes(q) ||
                      String(c.contactPhone || "").toLowerCase().includes(q) ||
                      String(c.telegramChatId || "").toLowerCase().includes(q)
                    );
                  })
                  .map((c) => {
                  const active = activeConv?.id === c.id;
                  const isTg = Boolean(c.telegramChatId) || !String(c.contactPhone || "").startsWith("+");
                  return (
                    <button
                      key={c.id}
                      onClick={() => selectConversation(c)}
                      className={`w-full p-4 text-left transition-colors flex items-start gap-3 ${
                        active ? "bg-purple-50/70 dark:bg-purple-950/40" : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      }`}
                    >
                      <div className="w-10 h-10 rounded-full bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 flex items-center justify-center font-bold text-xs flex-shrink-0">
                        {c.contactName?.[0] || "T"}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-baseline mb-1">
                          <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                            {c.contactName}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {new Date(c.lastMessageAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 truncate mb-1.5">{c.lastMessage || "No messages"}</p>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                              isTg
                                ? "bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-300"
                                : "bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300"
                            }`}
                          >
                            {isTg ? "Telegram" : "Legacy Phone"}
                          </span>
                          {c.unreadCount > 0 && (
                            <span className="w-4 h-4 rounded-full bg-[#B26CFF] text-white text-[10px] font-bold flex items-center justify-center">
                              {c.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Chat Window */}
          {activeConv ? (
            <div className="flex-1 flex flex-col bg-slate-100 dark:bg-slate-950 min-w-0">
              <div className="px-2.5 py-2 sm:p-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shadow-sm">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveConv(null);
                      setMessages([]);
                    }}
                    className="md:hidden p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold shrink-0"
                    title="Back to chats"
                  >
                    ←
                  </button>
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#B26CFF] text-white flex items-center justify-center font-bold text-sm shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                      {activeConv.contact?.name || activeConv.contactName}
                    </h3>
                    <p className="text-[10px] sm:text-[11px] text-slate-400 font-mono truncate">
                      {activeConv.contact?.telegramChatId || activeConv.contact?.phoneNumber || activeConv.contactPhone}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStartInboxCall("VOICE")}
                    title="Start Voice Call"
                    className="p-2 sm:px-2.5 sm:py-1.5 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-lg text-xs font-semibold flex items-center gap-1"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Voice</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartInboxCall("VIDEO")}
                    title="Start Video Call"
                    className="p-2 sm:px-2.5 sm:py-1.5 bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 text-[#7c3aed] dark:text-[#B26CFF] border border-purple-200 dark:border-purple-800 rounded-lg text-xs font-semibold flex items-center gap-1"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Video</span>
                  </button>
                  <button
                    onClick={handleSimulateInbound}
                    disabled={simulating}
                    title="Simulate Inbound"
                    className="p-2 sm:px-3 sm:py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#B26CFF]" />
                    <span className="hidden md:inline">{simulating ? "Simulating..." : "Simulate Inbound"}</span>
                  </button>
                  <button
                    onClick={() => {
                      setActiveConv(null);
                      setMessages([]);
                      setReplyToMsg(null);
                      setEditingMsg(null);
                    }}
                    title="Close chat"
                    className="hidden sm:inline-flex p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-500 hover:text-rose-600 rounded-lg transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {chatAlert && (
                <div
                  className={`mx-4 mt-3 p-2.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
                    chatAlert.type === "success"
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-rose-50 text-rose-700 border border-rose-200"
                  }`}
                >
                  <AlertCircle className="w-4 h-4" />
                  <span>{chatAlert.message}</span>
                </div>
              )}

              {!activeConv.contact?.telegramChatId &&
                (activeConv.contact?.phoneNumber || activeConv.contactPhone || "").startsWith("+") && (
                  <div className="mx-4 mt-3 p-2.5 rounded-xl text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>
                      Legacy demo phone contact ({activeConv.contact?.phoneNumber || activeConv.contactPhone}). Send{" "}
                      <code>/start</code> to your bot in Telegram — it will appear here automatically.
                    </span>
                  </div>
                )}

              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {messages.map((m) => {
                  const isOut = m.direction === "OUTBOUND";
                  let reactions: string[] = [];
                  try {
                    reactions = JSON.parse(m.reactionsJson || "[]");
                  } catch {
                    reactions = [];
                  }
                  const menuOpen = openMenuMsgId === m.id;

                  return (
                    <div key={m.id} className={`flex flex-col ${isOut ? "items-end" : "items-start"}`}>
                      <div className="relative max-w-[85%] sm:max-w-lg min-w-0">
                        <div
                          className={`relative rounded-2xl px-4 py-2.5 pr-8 text-sm shadow-sm ${
                            isOut
                              ? "bg-[#B26CFF] text-white rounded-br-sm"
                              : "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-bl-sm"
                          }`}
                        >
                          {/* Top-Right Dropdown Chevron */}
                          <button
                            type="button"
                            onClick={() => setOpenMenuMsgId(menuOpen ? null : m.id)}
                            className={`absolute top-2 right-2 p-0.5 rounded-md transition-colors ${
                              isOut
                                ? "text-purple-100 hover:bg-[#B26CFF]"
                                : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            }`}
                            title="Message options"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>

                          {m.replyToBody && (
                            <div
                              className={`mb-1.5 px-2.5 py-1.5 rounded-lg border-l-2 text-[11px] truncate ${
                                isOut
                                  ? "bg-[#8f3dff]/60 border-white/70 text-purple-100"
                                  : "bg-slate-100 dark:bg-slate-800 border-[#B26CFF] text-slate-600 dark:text-slate-300"
                              }`}
                            >
                              {m.replyToBody}
                            </div>
                          )}

                          {m.fileName && (
                            <div className="flex items-center gap-1.5 text-xs font-semibold mb-1 opacity-90">
                              <FileText className="w-3.5 h-3.5" />
                              <span>{m.fileName}</span>
                            </div>
                          )}

                          {editingMsg?.id === m.id ? (
                            <form onSubmit={handleSaveEdit} className="space-y-2 mt-1">
                              <input
                                type="text"
                                value={editText}
                                onChange={(e) => setEditText(e.target.value)}
                                className="w-full px-2.5 py-1 rounded-lg bg-white text-slate-900 text-xs outline-none"
                                autoFocus
                              />
                              <div className="flex gap-1.5 justify-end text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => setEditingMsg(null)}
                                  className="px-2 py-0.5 rounded bg-[#8f3dff] text-white"
                                >
                                  Cancel
                                </button>
                                <button type="submit" className="px-2 py-0.5 rounded bg-white text-purple-700 font-semibold">
                                  Save
                                </button>
                              </div>
                            </form>
                          ) : (
                            <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-xs sm:text-sm">{m.body}</p>
                          )}

                          <div className="flex items-center justify-end gap-1 mt-1 text-[10px] opacity-75">
                            <span>
                              {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </span>
                            {isOut && <CheckCheck className="w-3 h-3" />}
                          </div>
                        </div>

                        {/* Top-Right Dropdown Menu */}
                        {menuOpen && (
                          <div
                            className={`absolute top-8 ${
                              isOut ? "right-0" : "right-0"
                            } z-30 w-36 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1 text-xs text-slate-700 dark:text-slate-200`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setReplyToMsg(m);
                                setOpenMenuMsgId(null);
                              }}
                              className="w-full px-3 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                            >
                              <Reply className="w-3.5 h-3.5 text-[#B26CFF]" /> Reply
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setReactionPickerMsgId(reactionPickerMsgId === m.id ? null : m.id);
                                setOpenMenuMsgId(null);
                              }}
                              className="w-full px-3 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                            >
                              <Smile className="w-3.5 h-3.5 text-amber-500" /> React
                            </button>

                            {isOut ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsg(m);
                                  setEditText(m.body);
                                  setOpenMenuMsgId(null);
                                }}
                                className="w-full px-3 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                              >
                                <Pencil className="w-3.5 h-3.5 text-emerald-500" /> Edit
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setForwardMsg(m);
                                  setOpenMenuMsgId(null);
                                }}
                                className="w-full px-3 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                              >
                                <Forward className="w-3.5 h-3.5 text-[#B26CFF]" /> Forward
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleDelete(m.id)}
                              className="w-full px-3 py-1.5 text-left hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 flex items-center gap-2"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete
                            </button>
                          </div>
                        )}
                      </div>

                      {reactionPickerMsgId === m.id && (
                        <div className="mt-1 flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full px-2 py-1 shadow-md">
                          {QUICK_EMOJIS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => handleReact(m.id, em)}
                              className="hover:scale-125 transition-transform text-sm px-1"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      )}

                      {reactions.length > 0 && (
                        <div className="mt-1 flex items-center gap-1">
                          {reactions.map((r, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => handleReact(m.id, r)}
                              className="text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full px-2 py-0.5 shadow-sm"
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Reply Preview */}
              {replyToMsg && (
                <div className="px-4 py-2 bg-slate-200/70 dark:bg-slate-800 border-t border-slate-300 dark:border-slate-700 flex items-center justify-between text-xs">
                  <span className="truncate text-slate-700 dark:text-slate-200">
                    <strong>Replying to:</strong> {replyToMsg.body}
                  </span>
                  <button type="button" onClick={() => setReplyToMsg(null)} className="text-slate-500 hover:text-rose-600">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Attachment Preview */}
              {attachedFile && (
                <div className="px-4 py-2 bg-purple-50 dark:bg-purple-950/40 border-t border-purple-200 dark:border-purple-800 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-medium text-purple-800 dark:text-sky-200">
                    <FileText className="w-4 h-4" />
                    Attached: {attachedFile.name} ({Math.round(attachedFile.size / 1024)} KB)
                  </span>
                  <button type="button" onClick={() => setAttachedFile(null)} className="text-slate-500 hover:text-rose-600">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Sticker / Emoji Quick Tray */}
              {showStickerTray && (
                <div className="px-4 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-400 mr-1">Stickers &amp; Emojis:</span>
                  {["👋", "🎉", "🚀", "🔥", "❤️", "👍", "✅", "😂", "🙏", "📄", "💼", "⭐"].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setInputText((prev) => prev + st);
                        setShowStickerTray(false);
                      }}
                      className="text-xl hover:scale-125 transition-transform p-1"
                    >
                      {st}
                    </button>
                  ))}
                </div>
              )}

              {/* Input Bar (extra right padding so floating Assistant button never overlaps Send) */}
              <form
                onSubmit={handleSendMessage}
                className="p-2.5 sm:p-4 sm:pr-20 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5 sm:gap-2"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="*/*"
                  className="hidden"
                  onChange={(e) => setAttachedFile(e.target.files?.[0] || null)}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach image, audio/song, video, PDF, or any file"
                  className="p-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-purple-50 dark:hover:bg-purple-950/50 text-slate-600 dark:text-slate-300 hover:text-[#B26CFF] rounded-xl transition-colors"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowStickerTray(!showStickerTray)}
                  title="Stickers & Emojis"
                  className="p-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-purple-50 dark:hover:bg-purple-950/50 text-slate-600 dark:text-slate-300 hover:text-[#B26CFF] rounded-xl transition-colors"
                >
                  <Smile className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Write a reply..."
                  className="flex-1 min-w-0 px-3 sm:px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-[#B26CFF] outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || (!inputText.trim() && !attachedFile)}
                  className="px-5 py-2.5 bg-[#B26CFF] hover:bg-[#9b4dff] text-white rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  {sending ? "Sending..." : "Send"}
                </button>
              </form>
            </div>
          ) : (
            <div className="hidden md:flex flex-1 flex-col items-center justify-center p-8 text-center bg-slate-50 dark:bg-slate-950">
              <div className="max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-sm space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-purple-50 dark:bg-purple-950/50 text-[#B26CFF] flex items-center justify-center mx-auto">
                  <MessageSquare className="w-7 h-7" />
                </div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Telegram Shared Inbox
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Select a subscriber from the conversation list on the left to view messages, reply, react, forward, or send files.
                </p>
                <div className="pt-2 text-[11px] font-semibold text-[#B26CFF]">
                  {conversations.length} active conversation(s) ready
                </div>
              </div>
            </div>
          )}
          {activeConv && (
            <aside className="hidden xl:flex w-72 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex-col p-5 space-y-5 shrink-0">
              <div className="flex flex-col items-center text-center space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="w-14 h-14 rounded-full bg-[#B26CFF] text-white flex items-center justify-center font-bold text-lg">
                  {(activeConv.contact?.name || activeConv.contactName || "T")[0]}
                </div>
                <div>
                  <h3 className="font-bold text-sm">{activeConv.contact?.name || activeConv.contactName}</h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {activeConv.telegramUsername ? `@${activeConv.telegramUsername}` : "Telegram Subscriber"}
                  </p>
                </div>
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600">
                  {activeConv.optInStatus || "OPTED_IN"}
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Chat ID</p>
                  <p className="font-mono mt-0.5">{activeConv.telegramChatId || "Not linked"}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Phone / Key</p>
                  <p className="font-mono mt-0.5">{activeConv.contactPhone || "—"}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Last Activity</p>
                  <p className="mt-0.5 text-slate-500">
                    {activeConv.lastMessageAt ? new Date(activeConv.lastMessageAt).toLocaleString() : "—"}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <button
                  type="button"
                  onClick={() => handleStartInboxCall("VOICE")}
                  className="w-full py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Phone className="w-3.5 h-3.5" /> Start Voice Call
                </button>
                <button
                  type="button"
                  onClick={() => handleStartInboxCall("VIDEO")}
                  className="w-full py-2 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-[#7c3aed] dark:text-[#B26CFF] border border-purple-200 dark:border-purple-800 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Video className="w-3.5 h-3.5" /> Start Video Call
                </button>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Forward Message Modal */}
      {forwardMsg && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleForwardSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h2 className="font-bold text-base flex items-center gap-2">
              <Forward className="w-4 h-4 text-[#B26CFF]" /> Forward Message
            </h2>
            <p className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-800 p-3 rounded-xl truncate">
              {forwardMsg.body}
            </p>
            <select
              required
              value={forwardTargetId}
              onChange={(e) => setForwardTargetId(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
            >
              <option value="">Select Telegram subscriber...</option>
              {telegramRecipients.map((c) => (
                <option key={c.contactId} value={c.contactId}>
                  {c.contactName} ({c.telegramChatId || c.contactPhone})
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setForwardMsg(null)} className="px-4 py-2 text-xs text-slate-500">
                Cancel
              </button>
              <button
                type="submit"
                disabled={forwarding}
                className="px-4 py-2 bg-[#B26CFF] text-white rounded-xl text-xs font-semibold"
              >
                {forwarding ? "Forwarding..." : "Forward Now"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
