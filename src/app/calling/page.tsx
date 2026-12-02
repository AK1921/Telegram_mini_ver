"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { CallRecordingsHistory } from "@/components/calls/CallRecordingsHistory";
import {
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Sparkles,
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  User,
  Plus,
} from "lucide-react";

export default function CallingPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [calls, setCalls] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Call Modal & Active Session State
  const [isCallModalOpen, setIsCallModalOpen] = useState(false);
  const [selectedContactId, setSelectedContactId] = useState("");
  const [customName, setCustomName] = useState("");
  const [customPhone, setCustomPhone] = useState("");
  const [callNotes, setCallNotes] = useState("");

  // Live In-Call Session
  const [callActive, setCallActive] = useState(false);
  const [callState, setCallState] = useState<"INITIATING" | "RINGING" | "CONNECTED" | "ENDED">("INITIATING");
  const [callDuration, setCallDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [currentCallContact, setCurrentCallContact] = useState<any>(null);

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

  const loadData = () => {
    fetch("/api/calls")
      .then((res) => res.json())
      .then((data) => {
        setCalls(data.calls || []);
      });

    fetch("/api/contacts")
      .then((res) => res.json())
      .then((data) => {
        setContacts(data.contacts || []);
        if (data.contacts?.length > 0) {
          setSelectedContactId(data.contacts[0].id);
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (user) loadData();
  }, [user]);

  // Call duration counter
  useEffect(() => {
    let interval: any;
    if (callActive && callState === "CONNECTED") {
      interval = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [callActive, callState]);

  // Start outgoing call sequence
  const startCall = async () => {
    let contactObj = contacts.find((c) => c.id === selectedContactId);
    if (!contactObj && customPhone) {
      contactObj = {
        id: "temp_custom",
        name: customName || customPhone,
        phoneNumber: customPhone,
      };
    }
    if (!contactObj) return;

    setCurrentCallContact(contactObj);
    setCallActive(true);
    setCallState("INITIATING");
    setCallDuration(0);

    // Simulate Ringing after 1s
    setTimeout(() => {
      setCallState("RINGING");
    }, 1200);

    // Simulate Connected after 3s
    setTimeout(() => {
      setCallState("CONNECTED");
    }, 3200);
  };

  // End call and persist record to database
  const endCall = async () => {
    setCallState("ENDED");
    setCallActive(false);

    try {
      if (currentCallContact && currentCallContact.id !== "temp_custom") {
        await fetch("/api/calls", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contactId: currentCallContact.id,
            direction: "OUTBOUND",
            durationSeconds: callDuration || 15,
            status: "COMPLETED",
            notes: callNotes || `Call completed by ${user.name} via WhatsApp Calling.`,
          }),
        });
        loadData();
      }
    } finally {
      setTimeout(() => {
        setIsCallModalOpen(false);
        setCallNotes("");
      }, 1000);
    }
  };

  const formatSeconds = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const remainder = sec % 60;
    return `${mins < 10 ? "0" : ""}${mins}:${remainder < 10 ? "0" : ""}${remainder}`;
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      <Sidebar user={user} />

      <div className="flex-1 lg:pl-[var(--sidebar-w,240px)] flex flex-col min-w-0">
        <Header user={user} />

        <main className="flex-1 p-6 md:p-8 space-y-6 max-w-7xl mx-auto w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                WhatsApp Business Calling
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                High-fidelity voice calling integration via WhatsApp Business Calling API.
              </p>
            </div>

            <button
              onClick={() => {
                setIsCallModalOpen(true);
                setCallActive(false);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-md shadow-emerald-600/20 transition-all"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Start New WhatsApp Call</span>
            </button>
          </div>

          {/* Eligibility & Policy Card */}
          <div className="p-6 bg-gradient-to-r from-emerald-950 to-slate-900 border border-emerald-500/30 rounded-3xl text-white space-y-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
              <h3 className="font-bold text-sm">WhatsApp Calling API Requirements & Eligibility</h3>
            </div>
            <p className="text-xs text-emerald-100 leading-relaxed">
              Meta WhatsApp Business Calling operates via secure WebRTC audio channels. Eligibility
              requires: verified Meta Business Manager, phone number verified with 2-step PIN, Tier 2
              (10,000+ messages/day) messaging status, and calling feature enablement. In Phase 1,
              call signalling and telemetry events are simulated. In Phase 2, real WebRTC endpoints
              are engaged.
            </p>
          </div>

          {/* Calls Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 font-bold text-sm flex items-center justify-between">
              <span>Recent Call Logs</span>
              <span className="text-xs text-slate-400 font-normal">Active Agent: {user?.name}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold bg-slate-50/50 dark:bg-slate-900/50">
                    <th className="p-4">Contact</th>
                    <th className="p-4">Direction</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Duration</th>
                    <th className="p-4">Notes</th>
                    <th className="p-4">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {calls.map((call) => (
                    <tr key={call.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-4 font-semibold text-slate-900 dark:text-slate-100">
                        {call.contact?.name || "Customer"}
                        <p className="text-[10px] text-slate-400 font-mono">
                          {call.direction === "OUTBOUND" ? call.calleeNumber : call.callerNumber}
                        </p>
                      </td>
                      <td className="p-4">
                        <span className="inline-flex items-center gap-1 font-semibold text-[11px]">
                          {call.direction === "INBOUND" ? (
                            <PhoneIncoming className="w-3.5 h-3.5 text-blue-500" />
                          ) : (
                            <PhoneOutgoing className="w-3.5 h-3.5 text-emerald-500" />
                          )}
                          {call.direction}
                        </span>
                      </td>
                      <td className="p-4">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            call.status === "COMPLETED"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                              : "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                          }`}
                        >
                          {call.status}
                        </span>
                      </td>
                      <td className="p-4 font-mono">
                        {Math.floor(call.durationSeconds / 60)}m {call.durationSeconds % 60}s
                      </td>
                      <td className="p-4 text-slate-500 max-w-xs truncate">{call.notes}</td>
                      <td className="p-4 text-slate-400">
                        {new Date(call.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <CallRecordingsHistory />
        </main>
      </div>

      {/* START CALL MODAL & ACTIVE CALL DIALOG */}
      {isCallModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-md w-full p-6 space-y-5">
            {!callActive && callState !== "ENDED" ? (
              // Setup Screen
              <div className="space-y-4">
                <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <Phone className="w-4 h-4 text-emerald-600" />
                    <span>Make Outbound WhatsApp Call</span>
                  </h3>
                  <button
                    onClick={() => setIsCallModalOpen(false)}
                    className="text-xs text-slate-400 hover:text-slate-600 font-semibold"
                  >
                    Cancel
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Select Customer from Directory</label>
                  <select
                    value={selectedContactId}
                    onChange={(e) => setSelectedContactId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.phoneNumber})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Or Type Phone Number</label>
                  <input
                    type="text"
                    value={customPhone}
                    onChange={(e) => setCustomPhone(e.target.value)}
                    placeholder="+14155552671"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Call Notes (Optional)</label>
                  <input
                    type="text"
                    value={callNotes}
                    onChange={(e) => setCallNotes(e.target.value)}
                    placeholder="Customer requested pricing walkthrough"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                  />
                </div>

                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl text-[11px] text-emerald-800 dark:text-emerald-300 space-y-1">
                  <p className="font-semibold">Calling Agent: {user?.name}</p>
                  <p className="text-slate-500 dark:text-slate-400">Caller ID: {user?.organization?.whatsappConfig?.displayPhoneNumber || "+1 (555) 175-1962"}</p>
                </div>

                <button
                  type="button"
                  onClick={startCall}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
                >
                  <Phone className="w-4 h-4" />
                  <span>Initiate WhatsApp Voice Call</span>
                </button>
              </div>
            ) : (
              // ACTIVE CALL IN-PROGRESS SCREEN
              <div className="flex flex-col items-center text-center space-y-5 py-4">
                {/* Avatar with pulsing ring */}
                <div className="relative">
                  <div className={`w-20 h-20 rounded-full bg-emerald-500 text-white flex items-center justify-center text-2xl font-bold shadow-xl ${callState === "RINGING" ? "animate-pulse" : ""}`}>
                    {currentCallContact?.name?.[0] || "C"}
                  </div>
                  {callState === "CONNECTED" && (
                    <span className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-emerald-400 border-2 border-white dark:border-slate-900 animate-ping" />
                  )}
                </div>

                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {currentCallContact?.name || "Customer"}
                  </h3>
                  <p className="text-xs font-mono text-slate-400">
                    {currentCallContact?.phoneNumber}
                  </p>
                </div>

                {/* Call Status Badge & Timer */}
                <div className="space-y-1">
                  <span className={`text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full ${
                    callState === "CONNECTED"
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                      : callState === "RINGING"
                      ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300 animate-pulse"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  }`}>
                    {callState === "CONNECTED" ? "Connected (In Call)" : callState === "RINGING" ? "Ringing Customer..." : "Initiating Signalling..."}
                  </span>

                  {callState === "CONNECTED" && (
                    <p className="text-2xl font-mono font-bold text-emerald-600 pt-2">
                      {formatSeconds(callDuration)}
                    </p>
                  )}
                </div>

                {/* Audio wave animation */}
                {callState === "CONNECTED" && (
                  <div className="flex items-center gap-1.5 h-6">
                    <span className="w-1.5 h-3 bg-emerald-500 rounded-full animate-bounce" />
                    <span className="w-1.5 h-6 bg-emerald-500 rounded-full animate-bounce [animation-delay:0.2s]" />
                    <span className="w-1.5 h-4 bg-emerald-500 rounded-full animate-bounce [animation-delay:0.4s]" />
                    <span className="w-1.5 h-5 bg-emerald-500 rounded-full animate-bounce [animation-delay:0.1s]" />
                  </div>
                )}

                {/* Call Controls */}
                <div className="flex items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsMuted(!isMuted)}
                    className={`p-3 rounded-full border transition-colors ${
                      isMuted
                        ? "bg-amber-100 text-amber-700 border-amber-300"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 border-slate-300 dark:border-slate-700"
                    }`}
                    title={isMuted ? "Unmute" : "Mute"}
                  >
                    {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                  </button>

                  <button
                    type="button"
                    onClick={endCall}
                    className="px-6 py-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-lg shadow-rose-600/30 flex items-center gap-2 transition-all hover:scale-105"
                  >
                    <PhoneOff className="w-4 h-4" />
                    <span>End Call</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
