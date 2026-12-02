"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { X, Send, Sparkles, BookOpen, ExternalLink, HelpCircle, Mic, MicOff, Lock } from "lucide-react";
import Link from "next/link";
import { clearCachedPortalUser } from "@/lib/client-session";

interface AssistantMsg {
  role: "assistant" | "user";
  text: string;
  link?: string;
  suggestions?: string[];
  action?: string;
  currentEmail?: string;
}

export function HelpChatbotModal() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);

  // Inline Credentials Form state
  const [credEmail, setCredEmail] = useState("");
  const [credNewPass, setCredNewPass] = useState("");
  const [credConfirmPass, setCredConfirmPass] = useState("");
  const [credStatus, setCredStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [credSaving, setCredSaving] = useState(false);

  const [messages, setMessages] = useState<AssistantMsg[]>([
    {
      role: "assistant",
      text: "Hi! I'm your Telegram Portal Assistant. Ask me about any page, speak with the Mic to send a message to a subscriber (e.g. \"Send message to Sai hai hello\"), or update your portal credentials.",
      suggestions: [
        "Tell me about Dashboard",
        "Change my email or password",
        "Tell me about Subscribers",
        "How do I use Chatbot Builder?",
      ],
    },
  ]);

  if (pathname?.startsWith("/call/") || pathname?.startsWith("/checkout/") || pathname === "/inbox") {
    return null;
  }

  const handleSend = async (questionText?: string) => {
    const q = questionText || input;
    if (!q.trim() || loading) return;

    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setInput("");
    setLoading(true);
    setCredStatus(null);

    try {
      const res = await fetch("/api/help/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();

      if (data.currentEmail) {
        setCredEmail(data.currentEmail);
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data.answer || "Ask me about any section of the Telegram Portal.",
          link: data.relatedLink,
          suggestions: data.suggestedQuestions,
          action: data.action,
          currentEmail: data.currentEmail,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: "Sorry, I encountered an issue fetching that answer. Please try again.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleVoiceInput = () => {
    if (typeof window === "undefined") return;
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: "Voice recognition is not supported in this browser. Please type your command instead.",
        },
      ]);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setListening(true);
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      setListening(false);
      if (transcript.trim()) {
        handleSend(transcript.trim());
      }
    };
    recognition.onerror = () => {
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
    };
    recognition.start();
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredSaving(true);
    setCredStatus(null);
    try {
      const res = await fetch("/api/help/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: credEmail,
          newPassword: credNewPass,
          confirmPassword: credConfirmPass,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCredStatus({ type: "error", text: data.error || "Update failed" });
      } else {
        clearCachedPortalUser();
        setCredNewPass("");
        setCredConfirmPass("");
        setCredStatus({ type: "success", text: data.message || "Credentials updated!" });
      }
    } finally {
      setCredSaving(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setIsOpen(!isOpen)}
        title="Telegram Portal Assistant"
        className="fixed bottom-5 right-5 z-40 w-11 h-11 rounded-full bg-[#B26CFF] hover:bg-[#9b4dff] text-white shadow-lg shadow-[#B26CFF]/30 flex items-center justify-center transition-all hover:scale-110 active:scale-95 group"
      >
        <HelpCircle className="w-5 h-5 group-hover:rotate-12 transition-transform" />
      </button>

      {isOpen && (
        <div className="fixed bottom-20 right-4 sm:right-5 z-50 w-[94vw] sm:w-[420px] max-h-[600px] h-[78vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="p-3.5 bg-[#B26CFF] text-white flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div>
                <h3 className="font-semibold text-xs leading-tight">Telegram Portal Assistant</h3>
                <p className="text-[10px] text-purple-100">Voice Commands, Messaging &amp; Credentials</p>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-lg text-purple-100 hover:bg-white/15 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50 dark:bg-slate-950/50">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                <div
                  className={`max-w-[92%] p-3.5 rounded-2xl leading-relaxed whitespace-pre-line text-xs ${
                    m.role === "user"
                      ? "bg-[#B26CFF] text-white rounded-br-sm"
                      : "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-bl-sm shadow-sm"
                  }`}
                >
                  {m.text}

                  {/* Inline Credentials Update Form */}
                  {m.action === "OPEN_CREDENTIALS_FORM" && (
                    <form onSubmit={handleCredentialsSubmit} className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#B26CFF]">
                        <Lock className="w-3.5 h-3.5" /> Update Portal Credentials
                      </div>
                      <input
                        type="email"
                        required
                        value={credEmail}
                        onChange={(e) => setCredEmail(e.target.value)}
                        placeholder="Email"
                        className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                      />
                      <input
                        type="password"
                        value={credNewPass}
                        onChange={(e) => setCredNewPass(e.target.value)}
                        placeholder="New Password (min 6 chars)"
                        className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                      />
                      <input
                        type="password"
                        value={credConfirmPass}
                        onChange={(e) => setCredConfirmPass(e.target.value)}
                        placeholder="Confirm New Password"
                        className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                      />
                      {credStatus && (
                        <p
                          className={`text-[11px] font-semibold ${
                            credStatus.type === "success" ? "text-emerald-600" : "text-rose-600"
                          }`}
                        >
                          {credStatus.text}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={credSaving}
                        className="w-full py-1.5 bg-[#B26CFF] text-white rounded-lg text-xs font-semibold"
                      >
                        {credSaving ? "Updating..." : "Save Credentials"}
                      </button>
                    </form>
                  )}

                  {m.link && (
                    <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1.5 text-[#B26CFF] font-semibold hover:underline">
                      <Link href={m.link} onClick={() => setIsOpen(false)} className="inline-flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Open Page</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  )}
                </div>

                {m.suggestions && m.suggestions.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5 max-w-[95%]">
                    {m.suggestions.map((sug, sIdx) => (
                      <button
                        key={sIdx}
                        onClick={() => handleSend(sug)}
                        className="text-left text-[11px] px-2.5 py-1 rounded-full bg-white hover:bg-purple-50 dark:bg-slate-800 dark:hover:bg-purple-950 text-slate-700 dark:text-slate-300 hover:text-[#B26CFF] transition-colors border border-slate-200 dark:border-slate-700"
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-slate-400 text-xs">
                <div className="w-2 h-2 rounded-full bg-[#B26CFF] animate-ping" />
                <span>Processing...</span>
              </div>
            )}
          </div>

          {/* Input + Mic + Send */}
          <div className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <button
              type="button"
              onClick={handleVoiceInput}
              title={listening ? "Listening..." : "Speak voice command"}
              className={`p-2.5 rounded-xl transition-colors ${
                listening
                  ? "bg-rose-500 text-white animate-pulse"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-[#B26CFF]"
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
              placeholder={listening ? "Listening..." : "Ask, send msg to subscriber, or update login..."}
              className="flex-1 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs px-3.5 py-2.5 rounded-xl border-none outline-none focus:ring-2 focus:ring-[#B26CFF]"
            />
            <button
              onClick={() => handleSend()}
              disabled={loading || !input.trim()}
              className="p-2.5 bg-[#B26CFF] hover:bg-[#9b4dff] disabled:opacity-50 text-white rounded-xl transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
