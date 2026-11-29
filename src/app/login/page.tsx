"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Send, Lock, Mail, ArrowRight, ShieldCheck, UserCheck, Headphones, ChevronDown, Eye, EyeOff } from "lucide-react";
import { clearCachedPortalUser } from "@/lib/client-session";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showDemo, setShowDemo] = useState(false);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("tg_portal_email") : null;
    if (saved) setEmail(saved);

    // If user already has a valid session cookie, go straight to Dashboard
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) router.replace("/dashboard");
      })
      .catch(() => {});
  }, [router]);

  const handleLogin = async (loginEmail?: string, loginPass?: string) => {
    setError("");
    setLoading(true);

    const submitEmail = loginEmail || email;
    const submitPass = loginPass || password;

    try {
      clearCachedPortalUser();
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: submitEmail, password: submitPass }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Login failed");
      }

      if (rememberEmail && typeof window !== "undefined") {
        localStorage.setItem("tg_portal_email", submitEmail);
      }

      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Invalid credentials");
    } finally {
      setLoading(false);
    }
  };

  const fillQuick = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword("password123");
    handleLogin(demoEmail, "password123");
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-purple-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-8 backdrop-blur-xl">
        <div className="flex flex-col items-center text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-[#B26CFF] text-white flex items-center justify-center shadow-lg shadow-[#B26CFF]/30 mb-4">
            <Send className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Telegram Management Portal
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Owner &amp; Team Unified Sign-In
          </p>
        </div>

        {error && (
          <div className="mb-6 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLogin();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@company.com"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-[#B26CFF] outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full pl-10 pr-10 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-[#B26CFF] outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                title={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-500 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberEmail}
              onChange={(e) => setRememberEmail(e.target.checked)}
            />
            Remember my email on this device
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-[#B26CFF] hover:bg-[#9b4dff] text-white rounded-xl font-semibold text-sm shadow-md shadow-[#B26CFF]/25 flex items-center justify-center gap-2 transition-all disabled:opacity-60"
          >
            {loading ? "Authenticating..." : "Sign In to Portal"}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setShowDemo(!showDemo)}
            className="w-full flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
          >
            <span>Demo Role Accounts (Optional)</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showDemo ? "rotate-180" : ""}`} />
          </button>

          {showDemo && (
            <div className="space-y-2 mt-3">
              <button
                type="button"
                onClick={() => fillQuick("owner@company.com")}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#B26CFF] bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-between text-left transition-all"
              >
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-purple-500" />
                  <div>
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Alex Vance (Owner)
                    </p>
                    <p className="text-[10px] text-slate-500">owner@company.com • Full Bot Config &amp; Keys</p>
                  </div>
                </div>
                <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/60 px-2 py-0.5 rounded-full">
                  Owner
                </span>
              </button>

              <button
                type="button"
                onClick={() => fillQuick("admin@company.com")}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#B26CFF] bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-between text-left transition-all"
              >
                <div className="flex items-center gap-2.5">
                  <UserCheck className="w-4 h-4 text-[#B26CFF]" />
                  <div>
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Sarah Connor (Admin)
                    </p>
                    <p className="text-[10px] text-slate-500">admin@company.com • Campaigns &amp; Chatbot</p>
                  </div>
                </div>
                <span className="text-[10px] font-bold text-[#B26CFF] dark:text-purple-400 bg-purple-50 dark:bg-purple-950/60 px-2 py-0.5 rounded-full">
                  Admin
                </span>
              </button>

              <button
                type="button"
                onClick={() => fillQuick("agent@company.com")}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#B26CFF] bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-between text-left transition-all"
              >
                <div className="flex items-center gap-2.5">
                  <Headphones className="w-4 h-4 text-teal-500" />
                  <div>
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      James Bond (Agent)
                    </p>
                    <p className="text-[10px] text-slate-500">agent@company.com • Shared Inbox Support</p>
                  </div>
                </div>
                <span className="text-[10px] font-bold text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60 px-2 py-0.5 rounded-full">
                  Agent
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
