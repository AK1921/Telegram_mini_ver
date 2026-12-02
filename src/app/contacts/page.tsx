"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { usePortalUser } from "@/lib/client-session";
import {
  Users,
  UserPlus,
  Send,
  Search,
  CheckCircle2,
  Clock,
  Bot,
  Copy,
  X,
  Paperclip,
  MessageSquare,
  FileText,
  Trash2,
  Phone,
  Video,
  ChevronDown,
  Reply,
  Smile,
  Pencil,
  Forward,
  History,
} from "lucide-react";
import { CallRecordingsHistory } from "@/components/calls/CallRecordingsHistory";
import { playNotificationSound, showBrowserNotification } from "@/lib/notifications/push-sound";

const COUNTRY_PREFIXES = [
  { code: "+91", label: "+91 (IN)" },
  { code: "+1", label: "+1 (US)" },
  { code: "+44", label: "+44 (UK)" },
  { code: "+971", label: "+971 (UAE)" },
  { code: "+65", label: "+65 (SG)" },
  { code: "+61", label: "+61 (AU)" },
];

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

export default function ContactsPage() {
  const router = useRouter();
  const drawerFileRef = useRef<HTMLInputElement>(null);

  const { user } = usePortalUser();
  const [contacts, setContacts] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [botUsername, setBotUsername] = useState("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [optInFilter, setOptInFilter] = useState("");

  // Multi-select checkboxes for bulk send / bulk delete
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [bulkSending, setBulkSending] = useState(false);
  const [bulkStatus, setBulkStatus] = useState("");

  // Add Subscriber Modal
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [name, setName] = useState("");
  const [countryCode, setCountryCode] = useState("+91");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [telegramUsername, setTelegramUsername] = useState("");
  const [selectedGroup, setSelectedGroup] = useState("");
  const [createResult, setCreateResult] = useState<{
    telegramLinked: boolean;
    inviteLink: string;
    name: string;
  } | null>(null);

  // Inline Chat Drawer (Mini Shared Inbox + Full Message Actions + Calls)
  const [chatContact, setChatContact] = useState<any>(null);
  const [drawerMessages, setDrawerMessages] = useState<any[]>([]);
  const [drawerText, setDrawerText] = useState("");
  const [drawerFile, setDrawerFile] = useState<File | null>(null);
  const [drawerSending, setDrawerSending] = useState(false);
  const [drawerError, setDrawerError] = useState("");
  const [callBanner, setCallBanner] = useState("");
  const [openMenuMsgId, setOpenMenuMsgId] = useState<string | null>(null);
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<string | null>(null);
  const [replyToMsg, setReplyToMsg] = useState<any>(null);
  const [editingMsg, setEditingMsg] = useState<any>(null);
  const [editText, setEditText] = useState("");
  const [forwardMsg, setForwardMsg] = useState<any>(null);
  const [forwardTargetId, setForwardTargetId] = useState("");
  const [historyContact, setHistoryContact] = useState<any>(null);
  const [editContact, setEditContact] = useState<any>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editChatId, setEditChatId] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editStatus, setEditStatus] = useState("OPTED_IN");
  const [editSaving, setEditSaving] = useState(false);
  const [subOtpSent, setSubOtpSent] = useState(false);
  const [subOtpKey, setSubOtpKey] = useState("");
  const [subOtpCode, setSubOtpCode] = useState("");
  const [subOtpInfo, setSubOtpInfo] = useState("");
  const [subBotLink, setSubBotLink] = useState("");
  const [subVerified, setSubVerified] = useState(false);

  const loadContacts = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search) params.append("search", search);
    if (optInFilter) params.append("optIn", optInFilter);
    fetch(`/api/contacts${params.toString() ? `?${params.toString()}` : ""}`)
      .then((res) => res.json())
      .then((data) => {
        setContacts(data.contacts || []);
        setGroups(data.groups || []);
        setBotUsername(data.botUsername || "");
        setLoading(false);
      });
  };

  useEffect(() => {
    if (user) loadContacts();
  }, [user, search, optInFilter]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === contacts.length) setSelectedIds([]);
    else setSelectedIds(contacts.map((c) => c.id));
  };

  const handleDeleteSubscriber = async (id: string) => {
    const res = await fetch(`/api/contacts?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      if (chatContact?.id === id) setChatContact(null);
      loadContacts();
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    const res = await fetch(`/api/contacts?ids=${encodeURIComponent(selectedIds.join(","))}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setSelectedIds([]);
      loadContacts();
    }
  };

  const handleBulkSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0 || (!bulkText.trim() && !bulkFile)) return;
    setBulkSending(true);
    setBulkStatus("");
    try {
      let fileBase64: string | undefined;
      let fileName: string | undefined;
      let mimeType: string | undefined;
      if (bulkFile) {
        fileBase64 = await fileToBase64(bulkFile);
        fileName = bulkFile.name;
        mimeType = bulkFile.type || "application/octet-stream";
      }

      let okCount = 0;
      let failCount = 0;
      for (const cid of selectedIds) {
        const res = await fetch("/api/telegram/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contactId: cid,
            type: bulkFile ? "DOCUMENT" : "TEXT",
            text: bulkText,
            fileBase64,
            fileName,
            mimeType,
          }),
        });
        const d = await res.json();
        if (res.ok && d.success) okCount++;
        else failCount++;
      }
      setBulkStatus(`Sent to ${okCount} subscriber(s).${failCount > 0 ? ` ${failCount} skipped (not started bot yet).` : ""}`);
      if (okCount > 0) {
        setBulkText("");
        setBulkFile(null);
      }
    } finally {
      setBulkSending(false);
    }
  };

  const openEditModal = (c: any) => {
    setEditContact(c);
    setEditName(c.name || "");
    setEditPhone(c.phoneNumber || "");
    setEditChatId(c.telegramChatId || "");
    setEditUsername(c.telegramUsername || "");
    setEditEmail(c.email || "");
    setEditStatus(c.optInStatus || "OPTED_IN");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editContact || !editName.trim() || editSaving) return;
    setEditSaving(true);
    try {
      const res = await fetch("/api/contacts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editContact.id,
          name: editName.trim(),
          phoneNumber: editPhone.trim(),
          telegramChatId: editChatId.trim(),
          telegramUsername: editUsername.trim(),
          email: editEmail.trim(),
          optInStatus: editStatus,
        }),
      });
      const data = await res.json();
      if (res.ok && data.contact) {
        setContacts((prev) => prev.map((c) => (c.id === data.contact.id ? data.contact : c)));
        if (chatContact?.id === data.contact.id) {
          setChatContact(data.contact);
        }
        setEditContact(null);
        setCallBanner(`Updated subscriber "${data.contact.name}".`);
      } else {
        setCallBanner(data.error || "Failed to update subscriber");
      }
    } finally {
      setEditSaving(false);
    }
  };

  const handleSendSubscriberOtp = async () => {
    const fullPhone = phoneNumber.trim()
      ? phoneNumber.trim().startsWith("+")
        ? phoneNumber.trim()
        : `${countryCode}${phoneNumber.replace(/\D/g, "")}`
      : "";
    if (!fullPhone) {
      setSubOtpInfo("Enter a phone number first.");
      return;
    }
    setSubOtpInfo("Sending OTP...");
    const res = await fetch("/api/contacts/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "send", phoneNumber: fullPhone, name }),
    });
    const data = await res.json();
    if (!res.ok) {
      setSubOtpInfo(data.error || "Failed to send OTP");
      return;
    }
    setSubOtpSent(true);
    setSubOtpKey(data.otpKey || "");
    setSubBotLink(data.botLink || "");
    setSubOtpInfo(
      data.devCode
        ? `${data.message} (Code: ${data.devCode})`
        : data.message || "6-digit OTP sent to Telegram."
    );
  };

  const handleVerifySubscriberOtp = async () => {
    const fullPhone = phoneNumber.trim().startsWith("+")
      ? phoneNumber.trim()
      : `${countryCode}${phoneNumber.replace(/\D/g, "")}`;
    const res = await fetch("/api/contacts/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "verify",
        phoneNumber: fullPhone,
        otpKey: subOtpKey,
        code: subOtpCode,
        name,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.verified) {
      setSubOtpInfo(data.error || "Invalid OTP");
      return;
    }
    const sub = data.subscriber;
    if (sub?.name) setName(sub.name);
    if (sub?.telegramChatId) setTelegramChatId(sub.telegramChatId);
    if (sub?.telegramUsername) setTelegramUsername(sub.telegramUsername);
    setSubVerified(true);
    setSubOtpInfo("Verified! Telegram account details auto-filled. Click Save to finish.");
  };

  const handleCreateContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/contacts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        countryCode,
        phoneNumber: phoneNumber || undefined,
        telegramChatId: telegramChatId || undefined,
        telegramUsername,
        groupId: selectedGroup || undefined,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setCreateResult({
        telegramLinked: Boolean(data.telegramLinked),
        inviteLink: data.inviteLink || "",
        name,
      });
      setIsNewOpen(false);
      setName("");
      setPhoneNumber("");
      setTelegramChatId("");
      setTelegramUsername("");
      loadContacts();
      if (data.telegramLinked && data.contact) {
        openChatDrawer(data.contact);
      }
    }
  };

  const loadDrawerMessages = async (contact: any) => {
    const convRes = await fetch("/api/conversations");
    const convData = await convRes.json();
    const conv = (convData.conversations || []).find((c: any) => c.contactId === contact.id);
    if (conv) {
      const msgRes = await fetch(`/api/conversations/${conv.id}/messages`);
      const msgData = await msgRes.json();
      const nextMsgs = msgData.messages || [];
      setDrawerMessages((prev) => {
        if (prev.length > 0 && nextMsgs.length > prev.length) {
          const newest = nextMsgs[nextMsgs.length - 1];
          if (newest?.direction === "INBOUND") {
            playNotificationSound("inbound");
            showBrowserNotification(`Telegram: ${contact.name}`, newest.body || "New message");
          }
        }
        return nextMsgs;
      });
    } else {
      setDrawerMessages([]);
    }
  };

  const openChatDrawer = (contact: any) => {
    setChatContact(contact);
    setDrawerError("");
    setCallBanner("");
    setDrawerText("");
    setDrawerFile(null);
    setReplyToMsg(null);
    setEditingMsg(null);
    setOpenMenuMsgId(null);
    loadDrawerMessages(contact);
  };

  useEffect(() => {
    if (!chatContact) return;
    const t = setInterval(() => loadDrawerMessages(chatContact), 3000);
    return () => clearInterval(t);
  }, [chatContact?.id]);

  const handleStartCall = async (mode: "VOICE" | "VIDEO", targetContact?: any) => {
    const target = targetContact || chatContact;
    if (!target) return;
    setCallBanner("");
    setDrawerError("");
    const roomId = `call-${target.id.slice(-6)}-${Date.now().toString().slice(-4)}`;
    const envPublicUrl = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
    const origin = envPublicUrl.startsWith("https://")
      ? envPublicUrl
      : typeof window !== "undefined"
      ? window.location.origin
      : envPublicUrl;
    const callUrl = `${origin}/call/${roomId}?mode=${mode}&name=${encodeURIComponent(target.name)}&contactId=${encodeURIComponent(target.id)}`;
    const subscriberUrl = `${callUrl}&role=subscriber`;
    const isHttps = origin.startsWith("https://");
    const callText =
      mode === "VIDEO"
        ? `📹 Incoming Video Call\nJoin here: ${subscriberUrl}`
        : `📞 Incoming Voice Call\nJoin here: ${subscriberUrl}`;

    const buttons = isHttps
      ? [[{ text: mode === "VIDEO" ? "📹 Answer Video Call" : "📞 Answer Voice Call", url: subscriberUrl }]]
      : botUsername
      ? [[{ text: mode === "VIDEO" ? "📹 Answer Video Call" : "📞 Answer Voice Call", url: `https://t.me/${botUsername}?start=call_${roomId}` }]]
      : undefined;

    const res = await fetch("/api/telegram/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contactId: target.id,
        type: buttons ? "INTERACTIVE" : "TEXT",
        text: callText,
        buttons,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      const errMsg = data.sendResult?.errorReason || data.error || "Could not start call";
      setDrawerError(errMsg);
      setCallBanner(errMsg);
      return;
    }

    await fetch("/api/calls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contactId: target.id,
        direction: "OUTBOUND",
        durationSeconds: 0,
        status: "INITIATED",
        notes: `${mode} call started from portal (${roomId})`,
      }),
    }).catch(() => { });

    router.push(`/call/${roomId}?mode=${mode}&name=${encodeURIComponent(target.name)}&contactId=${encodeURIComponent(target.id)}`);
  };

  const handleDrawerSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!drawerText.trim() && !drawerFile) || !chatContact || drawerSending) return;
    setDrawerSending(true);
    setDrawerError("");
    try {
      let fileBase64: string | undefined;
      let fileName: string | undefined;
      let mimeType: string | undefined;
      if (drawerFile) {
        fileBase64 = await fileToBase64(drawerFile);
        fileName = drawerFile.name;
        mimeType = drawerFile.type || "application/octet-stream";
      }

      const res = await fetch("/api/telegram/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: chatContact.id,
          type: drawerFile ? "DOCUMENT" : "TEXT",
          text: drawerText,
          fileBase64,
          fileName,
          mimeType,
          replyToMessageId: replyToMsg?.telegramMessageId || undefined,
          replyToBody: replyToMsg?.body || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setDrawerError(data.sendResult?.errorReason || data.error || "Failed to send");
      } else {
        playNotificationSound("outbound");
        setDrawerText("");
        setDrawerFile(null);
        setReplyToMsg(null);
        await loadDrawerMessages(chatContact);
      }
    } finally {
      setDrawerSending(false);
    }
  };

  const handleDrawerReact = async (messageId: string, emoji: string) => {
    setReactionPickerMsgId(null);
    setOpenMenuMsgId(null);
    await fetch("/api/telegram/messages/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "react", messageId, emoji }),
    });
    if (chatContact) await loadDrawerMessages(chatContact);
  };

  const handleDrawerDelete = async (messageId: string) => {
    setOpenMenuMsgId(null);
    await fetch("/api/telegram/messages/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", messageId }),
    });
    if (chatContact) await loadDrawerMessages(chatContact);
  };

  const handleDrawerEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMsg || !editText.trim()) return;
    const res = await fetch("/api/telegram/messages/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "edit", messageId: editingMsg.id, newText: editText }),
    });
    if (res.ok) {
      setEditingMsg(null);
      setEditText("");
      if (chatContact) await loadDrawerMessages(chatContact);
    }
  };

  const handleDrawerForward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forwardMsg || !forwardTargetId) return;
    const res = await fetch("/api/telegram/messages/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "forward", messageId: forwardMsg.id, targetContactId: forwardTargetId }),
    });
    if (res.ok) {
      setForwardMsg(null);
      setForwardTargetId("");
    }
  };

  const connectedContacts = contacts.filter((c) => c.telegramChatId);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      <Sidebar user={user} />
      <div className="flex-1 lg:pl-[var(--sidebar-w,240px)] flex flex-col min-w-0">
        <Header user={user} />

        <main className="flex-1 p-4 sm:p-6 md:p-8 space-y-5 max-w-7xl mx-auto w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-5 h-5 sm:w-6 sm:h-6 text-[#B26CFF] shrink-0" />
                Telegram Subscribers &amp; Contacts
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Select subscribers to send files/messages, edit details, or start voice &amp; video calls.
              </p>
            </div>
            <button
              onClick={() => {
                setCreateResult(null);
                setIsNewOpen(true);
              }}
              className="w-full sm:w-auto justify-center px-4 py-2.5 bg-[#B26CFF] hover:bg-[#9b4dff] text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-sm shrink-0"
            >
              <UserPlus className="w-4 h-4" /> Add Subscriber
            </button>
          </div>

          {selectedIds.length > 0 && (
            <div className="p-3 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-purple-800 dark:text-sky-200">
                {selectedIds.length} subscriber(s) selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setBulkStatus("");
                    setIsBulkOpen(true);
                  }}
                  className="px-3.5 py-1.5 bg-[#B26CFF] hover:bg-[#9b4dff] text-white rounded-xl font-semibold flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" /> Send File / Message to Selected
                </button>
                <button
                  onClick={handleBulkDelete}
                  className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-semibold flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Selected
                </button>
              </div>
            </div>
          )}

          {createResult && (
            <div
              className={`p-4 rounded-2xl border text-xs space-y-2 ${createResult.telegramLinked
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
            >
              {createResult.telegramLinked ? (
                <p className="font-semibold">{createResult.name} is connected to Telegram! Chat opened.</p>
              ) : (
                <>
                  <p className="font-semibold">
                    {createResult.name} saved! Share this invite link so they can tap Start once on Telegram:
                  </p>
                  {createResult.inviteLink && (
                    <div className="flex items-center gap-2">
                      <code className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-mono">
                        {createResult.inviteLink}
                      </code>
                      <button
                        onClick={() => navigator.clipboard.writeText(createResult.inviteLink)}
                        className="px-3 py-1.5 bg-amber-600 text-white rounded-lg font-semibold flex items-center gap-1"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy Invite Link
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, phone, chat ID, or @username..."
                className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs"
              />
            </div>
            <select
              value={optInFilter}
              onChange={(e) => setOptInFilter(e.target.value)}
              className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs"
            >
              <option value="">All Statuses</option>
              <option value="OPTED_IN">Subscribed</option>
              <option value="OPTED_OUT">Opted Out</option>
            </select>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">Loading subscribers...</div>
            ) : contacts.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No subscribers found.</div>
            ) : (
              <>
              {/* Mobile Android-Style Card View */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {contacts.map((c) => {
                  const hasTg = Boolean(c.telegramChatId);
                  const inviteUrl = botUsername ? `https://t.me/${botUsername}?start=link_${c.id}` : "";
                  return (
                    <div key={c.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            className="mt-1"
                            checked={selectedIds.includes(c.id)}
                            onChange={() => toggleSelect(c.id)}
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-sm text-slate-900 dark:text-white truncate">
                              {c.name}
                              {c.telegramUsername && (
                                <span className="ml-1.5 text-xs text-[#B26CFF] font-normal">@{c.telegramUsername}</span>
                              )}
                            </p>
                            <p className="text-xs font-mono text-slate-500 truncate mt-0.5">{c.phoneNumber}</p>
                            {c.telegramChatId && (
                              <p className="text-[11px] font-mono text-[#B26CFF]">Chat ID: {c.telegramChatId}</p>
                            )}
                          </div>
                        </div>
                        {hasTg ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold shrink-0">
                            <CheckCircle2 className="w-3 h-3" /> Connected
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-semibold shrink-0">
                            Pending
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => openChatDrawer(c)}
                          className="flex-1 min-w-[90px] py-2 px-3 bg-[#B26CFF] hover:bg-[#9b4dff] text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <MessageSquare className="w-3.5 h-3.5" /> Chat
                        </button>
                        <button
                          onClick={() => handleStartCall("VOICE", c)}
                          className="py-2 px-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Phone className="w-3.5 h-3.5" /> Call
                        </button>
                        <button
                          onClick={() => handleStartCall("VIDEO", c)}
                          className="py-2 px-3 bg-purple-50 dark:bg-purple-950/40 text-[#7c3aed] dark:text-[#B26CFF] rounded-xl text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Video className="w-3.5 h-3.5" /> Video
                        </button>
                        <button
                          onClick={() => setHistoryContact(c)}
                          title="Call History"
                          className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl inline-flex items-center"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEditModal(c)}
                          title="Edit"
                          className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl inline-flex items-center"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteSubscriber(c.id)}
                          title="Delete"
                          className="p-2 bg-rose-50 dark:bg-rose-950/40 text-rose-600 rounded-xl inline-flex items-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        {!hasTg && inviteUrl && (
                          <button
                            onClick={() => navigator.clipboard.writeText(inviteUrl)}
                            className="w-full py-1.5 px-3 bg-amber-50 text-amber-800 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1"
                          >
                            <Copy className="w-3.5 h-3.5" /> Copy Invite Link
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3 w-10">
                        <input
                          type="checkbox"
                          checked={contacts.length > 0 && selectedIds.length === contacts.length}
                          onChange={toggleSelectAll}
                        />
                      </th>
                      <th className="px-4 py-3">Subscriber</th>
                      <th className="px-4 py-3">Phone / Chat ID</th>
                      <th className="px-4 py-3">Telegram Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {contacts.map((c) => {
                      const hasTg = Boolean(c.telegramChatId);
                      const inviteUrl = botUsername ? `https://t.me/${botUsername}?start=link_${c.id}` : "";
                      return (
                        <tr key={c.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(c.id)}
                              onChange={() => toggleSelect(c.id)}
                            />
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                            {c.name}
                            {c.telegramUsername && (
                              <span className="ml-1.5 text-[#B26CFF] font-normal">@{c.telegramUsername}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-300">
                            {c.phoneNumber}
                            {c.telegramChatId && (
                              <div className="text-[10px] text-[#B26CFF]">Chat ID: {c.telegramChatId}</div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {hasTg ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                                <CheckCircle2 className="w-3 h-3" /> Telegram Connected
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-semibold">
                                <Clock className="w-3 h-3" /> Not Started Yet
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right space-x-2">
                            {!hasTg && inviteUrl && (
                              <button
                                onClick={() => navigator.clipboard.writeText(inviteUrl)}
                                className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-lg font-semibold inline-flex items-center gap-1"
                              >
                                <Copy className="w-3 h-3" /> Invite
                              </button>
                            )}
                            <button
                              onClick={() => openChatDrawer(c)}
                              className="px-3 py-1.5 bg-[#B26CFF] hover:bg-[#9b4dff] text-white rounded-lg font-semibold inline-flex items-center gap-1"
                            >
                              <MessageSquare className="w-3 h-3" /> Chat
                            </button>
                            <button
                              onClick={() => handleStartCall("VOICE", c)}
                              title="Voice Call Subscriber"
                              className="p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg inline-flex items-center"
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleStartCall("VIDEO", c)}
                              title="Video Call Subscriber"
                              className="p-1.5 text-[#7c3aed] dark:text-[#B26CFF] hover:bg-purple-50 dark:hover:bg-purple-950/40 rounded-lg inline-flex items-center"
                            >
                              <Video className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setHistoryContact(c)}
                              title="Call & Video Recording History"
                              className="p-1.5 text-slate-500 hover:text-[#B26CFF] rounded-lg hover:bg-purple-50 dark:hover:bg-purple-950/40 inline-flex items-center"
                            >
                              <History className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => openEditModal(c)}
                              title="Edit subscriber"
                              className="p-1.5 text-slate-500 hover:text-[#B26CFF] rounded-lg hover:bg-purple-50 dark:hover:bg-purple-950/40 inline-flex items-center"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteSubscriber(c.id)}
                              title="Delete subscriber"
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 inline-flex items-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </div>

          {/* Clean Add Subscriber Modal */}
          {isNewOpen && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
              <form
                onSubmit={handleCreateContact}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4"
              >
                <h2 className="font-bold text-base flex items-center gap-2">
                  <Bot className="w-4 h-4 text-[#B26CFF]" /> Add Subscriber
                </h2>

                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="col-span-1 px-2.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold"
                  >
                    {COUNTRY_PREFIXES.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required={!telegramChatId}
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="Phone Number"
                    className="col-span-2 px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono"
                  />
                </div>

                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Person's Name"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />

                {/* Phone OTP Verification & Auto-Fill Telegram Account */}
                <div className="p-3 rounded-xl bg-purple-50/60 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-900 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#7c3aed] dark:text-[#B26CFF]">
                      {subVerified ? "✅ Phone & Telegram Verified" : "Verify Phone via OTP & Auto-Fill"}
                    </span>
                    <button
                      type="button"
                      onClick={handleSendSubscriberOtp}
                      className="px-2.5 py-1 rounded-lg bg-[#B26CFF] hover:bg-[#9b4dff] text-white text-[11px] font-semibold"
                    >
                      {subOtpSent ? "Resend OTP" : "Send OTP"}
                    </button>
                  </div>

                  {subOtpSent && !subVerified && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={subOtpCode}
                        onChange={(e) => setSubOtpCode(e.target.value)}
                        placeholder="6-digit OTP"
                        maxLength={6}
                        className="flex-1 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={handleVerifySubscriberOtp}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        Verify &amp; Fill
                      </button>
                    </div>
                  )}

                  {subOtpInfo && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{subOtpInfo}</p>
                  )}

                  {subBotLink && !subVerified && (
                    <a
                      href={subBotLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block text-[11px] font-semibold text-[#7c3aed] underline"
                    >
                      Open Telegram Bot to link this phone number →
                    </a>
                  )}
                </div>
                <input
                  type="text"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  placeholder="Telegram Chat ID (optional if known)"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono"
                />
                <input
                  type="text"
                  value={telegramUsername}
                  onChange={(e) => setTelegramUsername(e.target.value)}
                  placeholder="@username (optional)"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
                {groups.length > 0 && (
                  <select
                    value={selectedGroup}
                    onChange={(e) => setSelectedGroup(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                  >
                    <option value="">No Group</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setIsNewOpen(false)} className="px-4 py-2 text-xs text-slate-500">
                    Cancel
                  </button>
                  <button type="submit" className="px-4 py-2 bg-[#B26CFF] text-white rounded-xl text-xs font-semibold">
                    Save Subscriber
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Bulk Send File / Message Modal */}
          {isBulkOpen && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
              <form
                onSubmit={handleBulkSend}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4"
              >
                <h2 className="font-bold text-base">Send to {selectedIds.length} Selected Subscriber(s)</h2>
                <textarea
                  rows={3}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder="Optional message / caption..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
                <input
                  type="file"
                  accept="*/*"
                  onChange={(e) => setBulkFile(e.target.files?.[0] || null)}
                  className="text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-purple-50 file:text-purple-700 file:font-semibold"
                />
                {bulkStatus && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs">{bulkStatus}</div>
                )}
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setIsBulkOpen(false)} className="px-4 py-2 text-xs text-slate-500">
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={bulkSending || (!bulkText.trim() && !bulkFile)}
                    className="px-4 py-2 bg-[#B26CFF] text-white rounded-xl text-xs font-semibold disabled:opacity-50"
                  >
                    {bulkSending ? "Sending..." : "Send to Selected"}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Inline Slide-Over Chat Drawer with Full Dropdown Actions */}
          {chatContact && (
            <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#B26CFF] text-white">
                <div>
                  <h3 className="font-bold text-sm">{chatContact.name}</h3>
                  <p className="text-[11px] text-purple-100 font-mono">
                    {chatContact.telegramChatId ? `Chat ID: ${chatContact.telegramChatId}` : chatContact.phoneNumber}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleStartCall("VOICE")}
                    title="Voice Call"
                    className="p-1.5 rounded-lg bg-[#B26CFF] hover:bg-[#c084fc]"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartCall("VIDEO")}
                    title="Video Call"
                    className="p-1.5 rounded-lg bg-[#B26CFF] hover:bg-[#c084fc]"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                  <button onClick={() => setChatContact(null)} className="p-1.5 rounded-lg hover:bg-[#B26CFF]">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {callBanner && (
                <div className="px-4 py-2 bg-emerald-50 text-emerald-800 text-xs border-b border-emerald-200 break-all">
                  {callBanner}
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50 dark:bg-slate-950">
                {drawerMessages.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center mt-8">No messages yet. Start chatting below!</p>
                ) : (
                  drawerMessages.map((m) => {
                    const isOut = m.direction === "OUTBOUND";
                    const menuOpen = openMenuMsgId === m.id;
                    let reactions: string[] = [];
                    try {
                      reactions = JSON.parse(m.reactionsJson || "[]");
                    } catch {
                      reactions = [];
                    }
                    return (
                      <div key={m.id} className={`flex flex-col ${isOut ? "items-end" : "items-start"}`}>
                        <div className="relative max-w-[85%]">
                          <div
                            className={`relative rounded-2xl px-3.5 py-2 pr-7 text-xs ${isOut
                                ? "bg-[#B26CFF] text-white"
                                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                              }`}
                          >
                            <button
                              type="button"
                              onClick={() => setOpenMenuMsgId(menuOpen ? null : m.id)}
                              className={`absolute top-1.5 right-1.5 p-0.5 rounded ${isOut ? "text-purple-100 hover:bg-[#B26CFF]" : "text-slate-400 hover:bg-slate-100"
                                }`}
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                            {m.replyToBody && (
                              <div
                                className={`mb-1.5 px-2 py-1 rounded border-l-2 text-[10px] truncate ${
                                  isOut
                                    ? "bg-[#8f3dff]/60 border-white/70 text-purple-100"
                                    : "bg-slate-100 dark:bg-slate-800 border-[#B26CFF] text-slate-600 dark:text-slate-300"
                                }`}
                              >
                                {m.replyToBody}
                              </div>
                            )}
                            {m.fileName && (
                              <div className="flex items-center gap-1 font-semibold mb-1">
                                <FileText className="w-3 h-3" /> {m.fileName}
                              </div>
                            )}
                            {editingMsg?.id === m.id ? (
                              <form onSubmit={handleDrawerEditSave} className="space-y-1.5 mt-1">
                                <input
                                  type="text"
                                  value={editText}
                                  onChange={(e) => setEditText(e.target.value)}
                                  className="w-full px-2 py-1 rounded bg-white text-slate-900 text-xs outline-none"
                                  autoFocus
                                />
                                <div className="flex gap-1 justify-end text-[10px]">
                                  <button type="button" onClick={() => setEditingMsg(null)} className="px-2 py-0.5 rounded bg-[#8f3dff] text-white">
                                    Cancel
                                  </button>
                                  <button type="submit" className="px-2 py-0.5 rounded bg-white text-purple-700 font-semibold">
                                    Save
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <p className="whitespace-pre-wrap">{m.body}</p>
                            )}
                          </div>

                          {menuOpen && (
                            <div className="absolute top-7 right-0 z-30 w-32 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1 text-xs text-slate-700 dark:text-slate-200">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyToMsg(m);
                                  setOpenMenuMsgId(null);
                                }}
                                className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2"
                              >
                                <Reply className="w-3 h-3 text-[#B26CFF]" /> Reply
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReactionPickerMsgId(reactionPickerMsgId === m.id ? null : m.id);
                                  setOpenMenuMsgId(null);
                                }}
                                className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2"
                              >
                                <Smile className="w-3 h-3 text-amber-500" /> React
                              </button>
                              {isOut ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMsg(m);
                                    setEditText(m.body);
                                    setOpenMenuMsgId(null);
                                  }}
                                  className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2"
                                >
                                  <Pencil className="w-3 h-3 text-emerald-500" /> Edit
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setForwardMsg(m);
                                    setOpenMenuMsgId(null);
                                  }}
                                  className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2"
                                >
                                  <Forward className="w-3 h-3 text-[#B26CFF]" /> Forward
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDrawerDelete(m.id)}
                                className="w-full px-3 py-1.5 text-left hover:bg-rose-50 text-rose-600 flex items-center gap-2"
                              >
                                <Trash2 className="w-3 h-3" /> Delete
                              </button>
                            </div>
                          )}
                        </div>

                        {reactionPickerMsgId === m.id && (
                          <div className="mt-1 flex items-center gap-1 bg-white border border-slate-200 rounded-full px-2 py-0.5 shadow">
                            {QUICK_EMOJIS.map((em) => (
                              <button key={em} type="button" onClick={() => handleDrawerReact(m.id, em)} className="text-xs px-1">
                                {em}
                              </button>
                            ))}
                          </div>
                        )}

                        {reactions.length > 0 && (
                          <div className="mt-1 flex gap-1">
                            {reactions.map((r, ri) => (
                              <button
                                key={ri}
                                type="button"
                                onClick={() => handleDrawerReact(m.id, r)}
                                className="text-[11px] bg-white border border-slate-200 rounded-full px-1.5 py-0.5"
                              >
                                {r}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {drawerError && (
                <div className="px-4 py-2 bg-rose-50 text-rose-700 text-xs border-t border-rose-200">
                  {drawerError}
                </div>
              )}

              {replyToMsg && (
                <div className="px-4 py-1.5 bg-slate-200/70 text-xs flex items-center justify-between border-t">
                  <span className="truncate">Replying to: {replyToMsg.body}</span>
                  <button type="button" onClick={() => setReplyToMsg(null)}>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {drawerFile && (
                <div className="px-4 py-1.5 bg-purple-50 text-purple-800 text-xs flex items-center justify-between border-t">
                  <span className="truncate">Attached: {drawerFile.name}</span>
                  <button onClick={() => setDrawerFile(null)}>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <form onSubmit={handleDrawerSend} className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <input
                  ref={drawerFileRef}
                  type="file"
                  accept="*/*"
                  className="hidden"
                  onChange={(e) => setDrawerFile(e.target.files?.[0] || null)}
                />
                <button
                  type="button"
                  onClick={() => drawerFileRef.current?.click()}
                  title="Attach file, image, song, or PDF"
                  className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl text-slate-600 hover:text-[#B26CFF]"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  value={drawerText}
                  onChange={(e) => setDrawerText(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 px-3 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs outline-none"
                />
                <button
                  type="submit"
                  disabled={drawerSending}
                  className="px-3.5 py-2 bg-[#B26CFF] text-white rounded-xl text-xs font-semibold flex items-center gap-1"
                >
                  <Send className="w-3.5 h-3.5" />
                  {drawerSending ? "..." : "Send"}
                </button>
              </form>
            </div>
          )}

          {/* Forward Modal inside Subscribers */}
          {forwardMsg && (
            <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
              <form
                onSubmit={handleDrawerForward}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4"
              >
                <h2 className="font-bold text-base">Forward Message</h2>
                <select
                  required
                  value={forwardTargetId}
                  onChange={(e) => setForwardTargetId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                >
                  <option value="">Select Telegram subscriber...</option>
                  {connectedContacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.telegramChatId})
                    </option>
                  ))}
                </select>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setForwardMsg(null)} className="px-4 py-2 text-xs text-slate-500">
                    Cancel
                  </button>
                  <button type="submit" className="px-4 py-2 bg-[#B26CFF] text-white rounded-xl text-xs font-semibold">
                    Forward
                  </button>
                </div>
              </form>
            </div>
          )}
          {editContact && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
              <form
                onSubmit={handleSaveEdit}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-base flex items-center gap-2">
                    <Pencil className="w-4 h-4 text-[#B26CFF]" /> Edit Subscriber
                  </h2>
                  <button
                    type="button"
                    onClick={() => setEditContact(null)}
                    className="p-1 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Name</label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Phone Number</label>
                    <input
                      type="text"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Telegram Chat ID</label>
                      <input
                        type="text"
                        value={editChatId}
                        onChange={(e) => setEditChatId(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">@username</label>
                      <input
                        type="text"
                        value={editUsername}
                        onChange={(e) => setEditUsername(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Email (optional)</label>
                      <input
                        type="email"
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Opt-In Status</label>
                      <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                      >
                        <option value="OPTED_IN">OPTED_IN</option>
                        <option value="UNCONFIRMED">UNCONFIRMED</option>
                        <option value="OPTED_OUT">OPTED_OUT</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditContact(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-500"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={editSaving}
                    className="px-5 py-2 bg-[#B26CFF] hover:bg-[#9b4dff] disabled:opacity-60 text-white rounded-xl text-xs font-bold"
                  >
                    {editSaving ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </div>
          )}

          {historyContact && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto p-5 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-sm">
                      Call &amp; Recording History — {historyContact.name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {historyContact.telegramChatId ? `Chat ID: ${historyContact.telegramChatId}` : historyContact.phoneNumber}
                    </p>
                  </div>
                  <button
                    onClick={() => setHistoryContact(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <CallRecordingsHistory
                  contactId={historyContact.id}
                  contactName={historyContact.name}
                />
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
