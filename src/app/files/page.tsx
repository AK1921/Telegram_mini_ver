"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { usePortalUser } from "@/lib/client-session";
import { FileText, Upload, Send, CheckCircle2, AlertCircle } from "lucide-react";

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

export default function FilesPage() {
  const { user } = usePortalUser();
  const [files, setFiles] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [selectedContactId, setSelectedContactId] = useState("");
  const [manualTarget, setManualTarget] = useState("");
  const [caption, setCaption] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    if (user.organization?.telegramConfig?.defaultChatId) {
      setManualTarget(user.organization.telegramConfig.defaultChatId);
    }
    loadData();
  }, [user]);

  const loadData = async () => {
    const [fRes, cRes] = await Promise.all([
      fetch("/api/messages/history?filesOnly=true"),
      fetch("/api/contacts"),
    ]);
    const fData = await fRes.json();
    const cData = await cRes.json();
    setFiles(fData.messages || []);
    setContacts((cData.contacts || []).filter((c: any) => c.telegramChatId));
  };

  const handleUploadSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || (!selectedContactId && !manualTarget.trim())) return;

    setSending(true);
    setBanner(null);

    try {
      const base64 = await fileToBase64(selectedFile);
      const isPhone = manualTarget.trim().startsWith("+");

      const res = await fetch("/api/telegram/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: selectedContactId || undefined,
          phoneNumber: !selectedContactId && isPhone ? manualTarget.trim() : undefined,
          chatId: !selectedContactId && !isPhone ? manualTarget.trim() : undefined,
          text: caption || `Sent file: ${selectedFile.name}`,
          fileBase64: base64,
          fileName: selectedFile.name,
          mimeType: selectedFile.type || "application/octet-stream",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.sendResult?.errorReason || data.error || "Failed to send file");
      }
      setBanner({ type: "success", text: `File '${selectedFile.name}' sent to Telegram!` });
      setSelectedFile(null);
      setCaption("");
      loadData();
    } catch (err: any) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <Sidebar user={user} />
      <div className="flex-1 lg:pl-[var(--sidebar-w,240px)] flex flex-col min-w-0">
        <Header user={user} />
        <main className="p-6 max-w-5xl w-full mx-auto space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-6 h-6 text-[#B26CFF]" />
              Files &amp; Media Management
            </h1>
            <p className="text-sm text-slate-500">
              Send PDFs, images, songs/audio, videos, or any file (up to 50 MB) to any connected Telegram subscriber.
            </p>
          </div>

          {banner && (
            <div
              className={`p-3 rounded-xl border text-sm flex items-center gap-2 ${
                banner.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              {banner.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              <span>{banner.text}</span>
            </div>
          )}

          <form
            onSubmit={handleUploadSend}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
          >
            <h2 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Upload className="w-4 h-4 text-[#B26CFF]" />
              Send File, Image, Audio, Video or PDF
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <select
                value={selectedContactId}
                onChange={(e) => setSelectedContactId(e.target.value)}
                className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
              >
                <option value="">Select Connected Subscriber...</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.telegramChatId})
                  </option>
                ))}
              </select>

              <input
                type="text"
                disabled={Boolean(selectedContactId)}
                value={manualTarget}
                onChange={(e) => setManualTarget(e.target.value)}
                placeholder="Or enter Chat ID / Phone"
                className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono disabled:opacity-50"
              />

              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Optional caption"
                className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <input
                type="file"
                accept="*/*"
                required
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-purple-50 file:text-purple-700 file:font-semibold"
              />
              <button
                type="submit"
                disabled={sending || !selectedFile || (!selectedContactId && !manualTarget.trim())}
                className="w-full sm:w-auto justify-center px-5 py-2.5 bg-[#B26CFF] hover:bg-[#9b4dff] text-white rounded-xl text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {sending ? "Sending..." : "Send File"}
              </button>
            </div>
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 font-bold text-sm">
              File &amp; Media Transfer Log
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {files.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">No files or media transferred yet.</p>
              ) : (
                files.map((f) => (
                  <div key={f.id} className="p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                        <FileText className="w-4 h-4 text-[#B26CFF] shrink-0" />
                        <span className="truncate">{f.fileName || f.mediaUrl || "Media Attachment"}</span>
                      </p>
                      <p className="text-slate-500 mt-0.5 break-words">
                        To: {f.contact?.name} ({f.contact?.telegramChatId || f.contact?.phoneNumber}) • {f.body}
                      </p>
                    </div>
                    <span className="text-[11px] text-slate-400 shrink-0">{new Date(f.createdAt).toLocaleString()}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
