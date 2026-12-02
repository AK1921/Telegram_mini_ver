"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Send, Lock, Mail, ArrowRight, ShieldCheck, UserCheck, Headphones, ChevronDown, Eye, EyeOff, KeyRound, MessageCircle } from "lucide-react";
import { clearCachedPortalUser } from "@/lib/client-session";

const COUNTRY_PREFIXES = [
  { code: "+91", label: "🇮🇳 +91" },
  { code: "+1", label: "🇺🇸 +1" },
  { code: "+44", label: "🇬🇧 +44" },
  { code: "+971", label: "🇦🇪 +971" },
  { code: "+61", label: "🇦🇺 +61" },
  { code: "+65", label: "🇸🇬 +65" },
  { code: "+49", label: "🇩🇪 +49" },
  { code: "+81", label: "🇯🇵 +81" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showDemo, setShowDemo] = useState(false);
  const [loginTab, setLoginTab] = useState<"email" | "telegram">("email");
  const [tgCountryCode, setTgCountryCode] = useState("+91");
  const [tgIdentifier, setTgIdentifier] = useState("");
  const [tgAuthId, setTgAuthId] = useState("");
  const [tgCode, setTgCode] = useState("");
  const [tg2faPassword, setTg2faPassword] = useState("");
  const [tgName, setTgName] = useState("");
  const [tgStep, setTgStep] = useState<"request" | "verify" | "2fa">("request");
  const [tgInfo, setTgInfo] = useState("");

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

  const handleSendTelegramOtp = async () => {
    setError("");
    setTgInfo("");
    setLoading(true);
    try {
      const clean = tgIdentifier.trim();
      const fullPhone = clean.startsWith("+")
        ? clean
        : `${tgCountryCode}${clean.replace(/\D/g, "")}`;
      const res = await fetch("/api/auth/telegram-otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber: fullPhone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send code");
      setTgAuthId(data.authId);
      setTgStep("verify");
      setTgInfo(data.message || "Verification code sent to your Telegram app.");
    } catch (err: any) {
      setError(err.message || "Could not send Telegram code");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyTelegramOtp = async () => {
    setError("");
    setLoading(true);
    try {
      clearCachedPortalUser();
      const res = await fetch("/api/auth/telegram-otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          tgStep === "2fa"
            ? { authId: tgAuthId, password: tg2faPassword, is2FA: true, name: tgName }
            : { authId: tgAuthId, code: tgCode, name: tgName }
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid code");
      if (data.requires2FA) {
        setTgStep("2fa");
        setTgInfo("Two-step verification is enabled. Enter your Telegram password.");
        return;
      }
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Verification failed");
    } finally {
      setLoading(false);
    }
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

        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-6">
          <button
            type="button"
            onClick={() => {
              setLoginTab("email");
              setError("");
            }}
            className={`py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              loginTab === "email"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            Email &amp; Password
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginTab("telegram");
              setError("");
            }}
            className={`py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              loginTab === "telegram"
                ? "bg-white dark:bg-slate-900 text-[#7c3aed] dark:text-[#B26CFF] shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Phone OTP
          </button>
        </div>

        {loginTab === "telegram" ? (
          <div className="space-y-4">
            {tgInfo && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
                {tgInfo}
              </div>
            )}

            {tgStep === "request" ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Enter Phone Number
                  </label>
                  <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden focus-within:ring-2 focus-within:ring-[#B26CFF]">
                    <select
                      value={tgCountryCode}
                      onChange={(e) => setTgCountryCode(e.target.value)}
                      className="px-2.5 py-2.5 bg-transparent border-r border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none"
                    >
                      {COUNTRY_PREFIXES.map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      value={tgIdentifier}
                      onChange={(e) => setTgIdentifier(e.target.value)}
                      placeholder="9876543210"
                      className="flex-1 px-3 py-2.5 bg-transparent text-sm font-mono outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    Select your country prefix and enter your Telegram phone number to receive a verification OTP.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={loading || !tgIdentifier.trim()}
                  onClick={handleSendTelegramOtp}
                  className="w-full py-3 bg-[#B26CFF] hover:bg-[#9b4dff] disabled:opacity-60 text-white font-semibold rounded-xl shadow-lg shadow-[#B26CFF]/25 transition-all flex items-center justify-center gap-2 text-sm"
                >
                  {loading ? "Sending OTP..." : "Send OTP to Telegram"}
                  {!loading && <Send className="w-4 h-4" />}
                </button>
              </>
            ) : tgStep === "verify" ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Telegram Verification Code
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      value={tgCode}
                      onChange={(e) => setTgCode(e.target.value)}
                      placeholder="12345"
                      maxLength={8}
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm tracking-widest font-mono focus:ring-2 focus:ring-[#B26CFF] outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Your Name (for new registration, optional)
                  </label>
                  <input
                    type="text"
                    value={tgName}
                    onChange={(e) => setTgName(e.target.value)}
                    placeholder="e.g. Sai"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-[#B26CFF] outline-none"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTgStep("request");
                      setTgCode("");
                      setTgInfo("");
                    }}
                    className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={loading || tgCode.trim().length < 4}
                    onClick={handleVerifyTelegramOtp}
                    className="flex-1 py-3 bg-[#B26CFF] hover:bg-[#9b4dff] disabled:opacity-60 text-white font-semibold rounded-xl shadow-lg shadow-[#B26CFF]/25 transition-all flex items-center justify-center gap-2 text-sm"
                  >
                    {loading ? "Verifying..." : "Verify & Sign In"}
                    {!loading && <ArrowRight className="w-4 h-4" />}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Telegram Two-Step Verification Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      type="password"
                      value={tg2faPassword}
                      onChange={(e) => setTg2faPassword(e.target.value)}
                      placeholder="Enter your Telegram 2FA password"
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-[#B26CFF] outline-none"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={loading || !tg2faPassword}
                  onClick={handleVerifyTelegramOtp}
                  className="w-full py-3 bg-[#B26CFF] hover:bg-[#9b4dff] disabled:opacity-60 text-white font-semibold rounded-xl shadow-lg shadow-[#B26CFF]/25 transition-all flex items-center justify-center gap-2 text-sm"
                >
                  {loading ? "Signing In..." : "Complete 2FA & Sign In"}
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>
              </>
            )}
          </div>
        ) : (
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
        )}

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
