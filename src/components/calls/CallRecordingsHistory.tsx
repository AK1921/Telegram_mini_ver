"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Video,
  Mic,
  Trash2,
  Clock,
  MessageSquareText,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Download,
} from "lucide-react";

export interface CallRecordingItem {
  id: string;
  roomId: string;
  contactId?: string | null;
  contactName: string;
  mode: "AUDIO" | "VIDEO" | string;
  durationSeconds: number;
  discussionSummary: string;
  filePath: string;
  mimeType: string;
  fileSizeBytes: number;
  createdAt: string;
}

function formatDuration(sec: number) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export function CallRecordingsHistory({
  refreshKey = 0,
  dark = false,
  contactId,
  contactName,
}: {
  refreshKey?: number;
  dark?: boolean;
  contactId?: string;
  contactName?: string;
}) {
  const [recordings, setRecordings] = useState<CallRecordingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [minimizedIds, setMinimizedIds] = useState<Record<string, boolean>>({});
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  const loadRecordings = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (contactId) params.set("contactId", contactId);
      if (contactName) params.set("contactName", contactName);
      const qs = params.toString();
      const res = await fetch(`/api/calls/recordings${qs ? `?${qs}` : ""}`);
      if (res.ok) {
        const data = await res.json();
        setRecordings(data.recordings || []);
      }
    } catch {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecordings();
  }, [refreshKey, contactId, contactName]);

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/calls/recordings?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setRecordings((prev) => prev.filter((r) => r.id !== id));
      if (expandedId === id) setExpandedId(null);
    }
  };

  const handleFullscreen = (id: string) => {
    const el = videoRefs.current[id];
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  };

  const handlePip = async (id: string) => {
    const el = videoRefs.current[id] as any;
    if (!el) return;
    try {
      if (document.pictureInPictureElement) {
        await (document as any).exitPictureInPicture();
      } else if (el.requestPictureInPicture) {
        await el.requestPictureInPicture();
      }
    } catch {}
  };

  const toggleMinimize = (id: string) => {
    setMinimizedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const cardBg = dark
    ? "bg-slate-900 border-slate-800 text-white"
    : "bg-white border-slate-200 text-slate-900";
  const rowBg = dark
    ? "bg-slate-950/70 border-slate-800 hover:border-slate-700"
    : "bg-slate-50 border-slate-200 hover:border-slate-300";
  const mutedText = dark ? "text-slate-400" : "text-slate-500";

  return (
    <div className={`w-full rounded-2xl border p-5 space-y-4 ${cardBg}`}>
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Video className="w-4 h-4 text-[#B26CFF]" />
            Recorded Call History (Audio &amp; Video)
          </h2>
          <p className={`text-xs mt-0.5 ${mutedText}`}>
            Click the arrow on any call to watch the video (Fullscreen, Minimize, or Picture-in-Picture) or listen to audio.
          </p>
        </div>
        <span
          className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
            dark ? "bg-slate-800 text-slate-300" : "bg-purple-50 text-[#7c3aed]"
          }`}
        >
          {recordings.length} saved
        </span>
      </div>

      {loading ? (
        <p className={`text-xs py-4 text-center ${mutedText}`}>Loading call recordings...</p>
      ) : recordings.length === 0 ? (
        <p
          className={`text-xs py-6 text-center rounded-xl border border-dashed ${
            dark ? "border-slate-800 text-slate-500" : "border-slate-200 text-slate-400"
          }`}
        >
          No call recordings found. Start a voice or video call and click &quot;Record Call&quot; to save it here.
        </p>
      ) : (
        <div className="space-y-2.5">
          {recordings.map((rec) => {
            const isExpanded = expandedId === rec.id;
            const isVideo = rec.mode === "VIDEO";
            const isMinimized = Boolean(minimizedIds[rec.id]);
            const dateLabel = new Date(rec.createdAt).toLocaleString();

            return (
              <div key={rec.id} className={`rounded-xl border transition-colors ${rowBg}`}>
                <div className="p-3.5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : rec.id)}
                    className="flex items-center gap-3 text-left flex-1 min-w-0"
                    aria-label={isExpanded ? "Collapse recording" : "Expand recording"}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isExpanded
                          ? "bg-[#B26CFF] text-white"
                          : dark
                          ? "bg-slate-800 text-slate-300"
                          : "bg-white border border-slate-200 text-slate-600"
                      }`}
                    >
                      {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-xs truncate">{rec.contactName}</span>
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isVideo ? "bg-purple-500/15 text-[#B26CFF]" : "bg-emerald-500/15 text-emerald-500"
                          }`}
                        >
                          {isVideo ? <Video className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                          {rec.mode}
                        </span>
                        <span className={`inline-flex items-center gap-1 text-[11px] font-mono ${mutedText}`}>
                          <Clock className="w-3 h-3" />
                          {formatDuration(rec.durationSeconds)}
                        </span>
                        <span className={`text-[11px] ${mutedText}`}>{dateLabel}</span>
                      </div>

                      {rec.discussionSummary && (
                        <p className={`text-xs mt-1 flex items-center gap-1.5 truncate ${mutedText}`}>
                          <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{rec.discussionSummary}</span>
                        </p>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1">
                    <a
                      href={rec.filePath}
                      download
                      className={`p-1.5 rounded-lg transition-colors ${
                        dark
                          ? "text-slate-500 hover:text-emerald-400 hover:bg-slate-800"
                          : "text-slate-400 hover:text-emerald-600 hover:bg-emerald-50"
                      }`}
                      title="Download recording"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDelete(rec.id)}
                      className={`p-1.5 rounded-lg transition-colors ${
                        dark
                          ? "text-slate-500 hover:text-rose-400 hover:bg-slate-800"
                          : "text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      }`}
                      title="Delete recording"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className={`px-4 pb-4 pt-2 border-t space-y-2.5 ${dark ? "border-slate-800" : "border-slate-200"}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className={`text-xs ${mutedText}`}>
                        <strong className={dark ? "text-slate-200" : "text-slate-700"}>Brief Discussion:</strong>{" "}
                        {rec.discussionSummary || "No summary notes added."}
                      </p>

                      {isVideo && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleMinimize(rec.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 border ${
                              dark
                                ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                            }`}
                            title={isMinimized ? "Expand player" : "Minimize player"}
                          >
                            {isMinimized ? <Maximize2 className="w-3 h-3" /> : <Minimize2 className="w-3 h-3" />}
                            {isMinimized ? "Expand" : "Minimize"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePip(rec.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 border ${
                              dark
                                ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                            }`}
                            title="Picture-in-Picture"
                          >
                            <PictureInPicture2 className="w-3 h-3" />
                            PiP
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFullscreen(rec.id)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 bg-[#B26CFF] text-white hover:bg-[#9b4dff]"
                            title="Fullscreen"
                          >
                            <Maximize2 className="w-3 h-3" />
                            Fullscreen
                          </button>
                        </div>
                      )}
                    </div>

                    {isVideo ? (
                      <video
                        ref={(el) => {
                          videoRefs.current[rec.id] = el;
                        }}
                        src={rec.filePath}
                        controls
                        preload="metadata"
                        className={`rounded-xl bg-black border border-slate-800 transition-all ${
                          isMinimized ? "w-56 max-h-32" : "w-full max-h-80"
                        }`}
                      />
                    ) : (
                      <audio src={rec.filePath} controls preload="metadata" className="w-full" />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
