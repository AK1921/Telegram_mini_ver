"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { usePortalUser } from "@/lib/client-session";
import {
  Smartphone,
  QrCode,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  LogOut,
  RefreshCw,
  Lock,
  KeyRound,
} from "lucide-react";

export default function TelegramAccountPage() {
  const { user, authLoading } = usePortalUser();
  const [statusLoading, setStatusLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [account, setAccount] = useState<any>(null);
  const [tab, setTab] = useState<"phone" | "qr">("phone");

  // Phone auth state
  const [phoneNumber, setPhoneNumber] = useState("");
  const [authId, setAuthId] = useState("");
  const [code, setCode] = useState("");
  const [twoFaPassword, setTwoFaPassword] = useState("");
  const [phoneStep, setPhoneStep] = useState<"input" | "code" | "2fa">("input");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  // QR auth state
  const [qrAuthId, setQrAuthId] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [qrStatus, setQrStatus] = useState<"IDLE" | "PENDING" | "AUTHORIZED" | "ERROR">("IDLE");

  const loadStatus = async () => {
    setStatusLoading(true);
    try {
      const res = await fetch("/api/telegram-auth/status");
      if (res.ok) {
        const d = await res.json();
        setConfigured(Boolean(d.configured));
        setAccount(d.account || null);
      }
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    if (user) loadStatus();
  }, [user]);

  // Poll QR status when pending
  useEffect(() => {
    if (!qrAuthId || qrStatus !== "PENDING") return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/telegram-auth/qr/status?authId=${encodeURIComponent(qrAuthId)}`);
        const d = await res.json();
        if (d.status === "AUTHORIZED") {
          setQrStatus("AUTHORIZED");
          setAccount(d.account);
          setQrAuthId("");
          setInfo("Telegram account connected via QR Code!");
          clearInterval(interval);
        } else if (d.status === "ERROR" || d.status === "EXPIRED") {
          setQrStatus("ERROR");
          setError(d.error || "QR code expired. Please generate a new one.");
          setQrAuthId("");
          clearInterval(interval);
        } else if (d.qrDataUrl) {
          setQrDataUrl(d.qrDataUrl);
        }
      } catch {}
    }, 2000);
    return () => clearInterval(interval);
  }, [qrAuthId, qrStatus]);

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Loading Telegram Account Connection...
      </div>
    );
  }

  const handleSendPhoneCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const res = await fetch("/api/telegram-auth/phone/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed to send code");
      setAuthId(d.authId);
      setPhoneStep("code");
      setInfo("Verification code sent to your Telegram app.");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/telegram-auth/phone/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authId, code }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Verification failed");
      if (d.requires2FA) {
        setPhoneStep("2fa");
        setInfo("Two-step verification is enabled on this account. Enter your Telegram password.");
      } else {
        setAccount(d.account);
        setPhoneStep("input");
        setCode("");
        setInfo("Telegram account connected successfully!");
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/telegram-auth/phone/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authId, password: twoFaPassword }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "2FA verification failed");
      setAccount(d.account);
      setPhoneStep("input");
      setCode("");
      setTwoFaPassword("");
      setInfo("Telegram account connected with Two-Step Verification!");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleStartQr = async () => {
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const res = await fetch("/api/telegram-auth/qr/start", { method: "POST" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed to generate QR");
      setQrAuthId(d.authId);
      setQrDataUrl(d.qrDataUrl);
      setQrStatus("PENDING");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    try {
      await fetch("/api/telegram-auth/disconnect", { method: "POST" });
      setAccount(null);
      setInfo("Telegram account disconnected.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      <Sidebar user={user} />
      <div className="flex-1 lg:pl-[var(--sidebar-w,240px)] flex flex-col min-w-0">
        <Header user={user} />

        <main className="flex-1 p-6 md:p-8 max-w-4xl mx-auto w-full space-y-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Telegram Account Connection (MTProto)</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Securely link your personal Telegram account via Mobile Number (+ 2FA) or QR Code. Separate from your BotFather bot &amp; portal login.
            </p>
          </div>

          {!configured && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                <code>TELEGRAM_API_ID</code> and <code>TELEGRAM_API_HASH</code> are not configured in <code>.env</code>.
              </span>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {info && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {info}
            </div>
          )}

          {/* Connected Account Status */}
          {statusLoading ? (
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              Checking Telegram session...
            </div>
          ) : account ? (
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-bold text-base">
                        {[account.firstName, account.lastName].filter(Boolean).join(" ") || "Connected Telegram User"}
                      </h2>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600">
                        CONNECTED ({account.authMethod})
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">
                      {account.username ? `@${account.username}` : ""} • ID: {account.telegramUserId}{" "}
                      {account.phoneNumber ? `• ${account.phoneNumber}` : ""}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDisconnect}
                  disabled={busy}
                  className="px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" /> Disconnect Account
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6 shadow-sm">
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl max-w-md">
                <button
                  type="button"
                  onClick={() => {
                    setTab("phone");
                    setError("");
                  }}
                  className={`py-2.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-2 transition-all ${
                    tab === "phone"
                      ? "bg-white dark:bg-slate-900 text-[#7c3aed] dark:text-[#B26CFF] shadow-sm"
                      : "text-slate-500"
                  }`}
                >
                  <Smartphone className="w-4 h-4" /> Phone Number Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab("qr");
                    setError("");
                  }}
                  className={`py-2.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-2 transition-all ${
                    tab === "qr"
                      ? "bg-white dark:bg-slate-900 text-[#7c3aed] dark:text-[#B26CFF] shadow-sm"
                      : "text-slate-500"
                  }`}
                >
                  <QrCode className="w-4 h-4" /> Login with QR Code
                </button>
              </div>

              {tab === "phone" ? (
                <div className="max-w-md space-y-4">
                  {phoneStep === "input" && (
                    <form onSubmit={handleSendPhoneCode} className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold mb-1.5">
                          Telegram Mobile Number (with Country Code)
                        </label>
                        <input
                          type="text"
                          required
                          value={phoneNumber}
                          onChange={(e) => setPhoneNumber(e.target.value)}
                          placeholder="+919876543210"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busy || !configured}
                        className="w-full py-2.5 rounded-xl bg-[#B26CFF] hover:bg-[#9b4dff] disabled:opacity-50 text-white text-xs font-bold"
                      >
                        {busy ? "Sending Code..." : "Continue & Send Verification Code"}
                      </button>
                    </form>
                  )}

                  {phoneStep === "code" && (
                    <form onSubmit={handleVerifyCode} className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold mb-1.5">
                          Telegram Verification Code
                        </label>
                        <div className="relative">
                          <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                          <input
                            type="text"
                            required
                            value={code}
                            onChange={(e) => setCode(e.target.value)}
                            placeholder="12345"
                            className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono tracking-widest"
                          />
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setPhoneStep("input")}
                          className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                        >
                          Back
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="flex-1 py-2.5 rounded-xl bg-[#B26CFF] hover:bg-[#9b4dff] text-white text-xs font-bold"
                        >
                          {busy ? "Verifying..." : "Verify Code"}
                        </button>
                      </div>
                    </form>
                  )}

                  {phoneStep === "2fa" && (
                    <form onSubmit={handleVerify2FA} className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold mb-1.5">
                          Two-Step Verification Password
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                          <input
                            type="password"
                            required
                            value={twoFaPassword}
                            onChange={(e) => setTwoFaPassword(e.target.value)}
                            placeholder="Enter your Telegram 2FA password"
                            className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full py-2.5 rounded-xl bg-[#B26CFF] hover:bg-[#9b4dff] text-white text-xs font-bold"
                      >
                        {busy ? "Signing In..." : "Complete Two-Step Verification"}
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                <div className="max-w-md space-y-4">
                  <p className="text-xs text-slate-500">
                    Open Telegram on your phone → <strong>Settings → Devices → Link Desktop Device</strong> and scan the QR code below.
                  </p>
                  {qrDataUrl && qrStatus === "PENDING" ? (
                    <div className="flex flex-col items-center p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                      <img src={qrDataUrl} alt="Telegram Login QR Code" className="w-56 h-56 rounded-xl bg-white p-2" />
                      <span className="text-xs text-[#B26CFF] font-semibold flex items-center gap-1.5">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Waiting for scan in Telegram...
                      </span>
                    </div>
                  ) : null}
                  <button
                    type="button"
                    disabled={busy || !configured}
                    onClick={handleStartQr}
                    className="px-5 py-2.5 rounded-xl bg-[#B26CFF] hover:bg-[#9b4dff] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2"
                  >
                    <QrCode className="w-4 h-4" />
                    {busy ? "Generating QR..." : qrStatus === "PENDING" ? "Regenerate QR Code" : "Generate Telegram Login QR"}
                  </button>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

