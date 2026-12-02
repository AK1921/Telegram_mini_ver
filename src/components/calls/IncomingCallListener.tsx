"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneIncoming, PhoneOff, Video, PhoneCall } from "lucide-react";
import { startDefaultRingtone, stopDefaultRingtone } from "@/lib/notifications/ringtone";

interface IncomingCall {
  id: string;
  roomId: string;
  mode: "VOICE" | "VIDEO";
  contactId: string;
  contactName: string;
}

export function IncomingCallListener() {
  const router = useRouter();
  const [incoming, setIncoming] = useState<IncomingCall | null>(null);
  const dismissedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const poll = async () => {
      try {
        const res = await fetch("/api/calls/incoming");
        if (!res.ok) return;
        const d = await res.json();
        const call: IncomingCall | null = d.incomingCall || null;

        if (call && !dismissedRef.current.has(call.id)) {
          setIncoming(call);
          startDefaultRingtone();
        } else if (!call) {
          setIncoming(null);
          stopDefaultRingtone();
        }
      } catch {}
    };

    poll();
    const timer = setInterval(poll, 3000);
    return () => {
      clearInterval(timer);
      stopDefaultRingtone();
    };
  }, []);

  if (!incoming) return null;

  const handleAccept = async () => {
    dismissedRef.current.add(incoming.id);
    stopDefaultRingtone();
    await fetch("/api/calls/incoming", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ callId: incoming.id, action: "ACCEPT" }),
    }).catch(() => {});
    const target = incoming;
    setIncoming(null);
    router.push(
      `/call/${target.roomId}?mode=${target.mode}&name=${encodeURIComponent(
        target.contactName
      )}&contactId=${encodeURIComponent(target.contactId)}`
    );
  };

  const handleDecline = async () => {
    const target = incoming;
    dismissedRef.current.add(target.id);
    stopDefaultRingtone();
    await Promise.all([
      fetch("/api/calls/incoming", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callId: target.id, action: "DECLINE" }),
      }),
      fetch("/api/calls/signal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId: target.roomId, senderRole: "PORTAL", signalType: "REJECT" }),
      }),
    ]).catch(() => {});
    setIncoming(null);
  };

  return (
    <div className="fixed top-4 right-4 z-[90] w-80 bg-slate-900 text-white border border-[#B26CFF] rounded-2xl shadow-2xl p-4 space-y-3 animate-in fade-in slide-in-from-top-3">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-[#B26CFF] flex items-center justify-center animate-bounce shrink-0">
          {incoming.mode === "VIDEO" ? (
            <Video className="w-5 h-5 text-white" />
          ) : (
            <PhoneIncoming className="w-5 h-5 text-white" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#B26CFF]">
            Incoming Telegram {incoming.mode === "VIDEO" ? "Video" : "Voice"} Call
          </p>
          <p className="font-bold text-sm truncate">{incoming.contactName}</p>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleDecline}
          className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold flex items-center justify-center gap-1.5"
        >
          <PhoneOff className="w-3.5 h-3.5" /> Decline
        </button>
        <button
          type="button"
          onClick={handleAccept}
          className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold flex items-center justify-center gap-1.5"
        >
          <PhoneCall className="w-3.5 h-3.5" /> Answer
        </button>
      </div>
    </div>
  );
}

