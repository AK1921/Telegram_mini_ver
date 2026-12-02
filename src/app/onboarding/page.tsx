"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import {
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  BookOpen,
  DollarSign,
  Phone,
  HelpCircle,
  ExternalLink,
} from "lucide-react";

export default function OnboardingPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);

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

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      <Sidebar user={user} />

      <div className="flex-1 lg:pl-[var(--sidebar-w,240px)] flex flex-col min-w-0">
        <Header user={user} />

        <main className="flex-1 p-6 md:p-8 space-y-8 max-w-5xl mx-auto w-full">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              WhatsApp Business Platform Getting Started Guide
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Comprehensive setup manual, Meta Cloud API policies, US marketing rules & error troubleshooting.
            </p>
          </div>

          {/* CRITICAL POLICY CALLOUT: US MARKETING LIMITS */}
          <div className="p-6 rounded-3xl bg-amber-500/10 border-2 border-amber-500/30 text-amber-950 dark:text-amber-100 space-y-3">
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-6 h-6 text-amber-600 dark:text-amber-400 flex-shrink-0" />
              <h2 className="text-base font-bold text-amber-900 dark:text-amber-300">
                CRITICAL NOTICE: Meta Marketing Restrictions for US Phone Numbers (+1)
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-amber-900/90 dark:text-amber-200/90">
              Meta enforces severe ecosystem delivery restrictions on <b>Marketing template messages</b> sent to
              United States and Canada (+1 area code) recipients. Marketing messages to US numbers frequently fail
              with <b>Meta Error 131049 ("Ecosystem Engagement / Marketing Limits")</b>.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 text-xs">
              <div className="p-3 rounded-xl bg-white/60 dark:bg-slate-900/60 border border-amber-200/60 dark:border-amber-800/60">
                <span className="font-bold text-rose-600">Restricted / Blocked:</span>
                <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                  Marketing category templates sent to US numbers without recent user engagement.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-white/60 dark:bg-slate-900/60 border border-emerald-200/60 dark:border-emerald-800/60">
                <span className="font-bold text-emerald-600">100% Allowed & Unaffected:</span>
                <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                  <b>Utility</b> (order tracking, reminders) and <b>Authentication</b> (OTP codes) templates deliver reliably!
                </p>
              </div>
            </div>
          </div>

          {/* STEP-BY-STEP CHECKLIST */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 shadow-sm space-y-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-emerald-600" />
              <span>Step-by-Step Meta Onboarding Roadmap</span>
            </h2>

            <div className="space-y-4 text-xs">
              {/* Step 1 */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs">1</span>
                  <span>Create Meta Business Account & Complete Verification</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 pl-8 leading-relaxed">
                  Go to <a href="https://business.facebook.com" target="_blank" className="text-emerald-600 underline">business.facebook.com</a>. Create your Business Manager. Upload business registration documents for Meta Business Verification to unlock higher messaging tiers (10K+ messages/day).
                </p>
              </div>

              {/* Step 2 */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs">2</span>
                  <span>Create Meta Developer App & Attach WhatsApp Product</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 pl-8 leading-relaxed">
                  Go to <a href="https://developers.facebook.com" target="_blank" className="text-emerald-600 underline">developers.facebook.com</a>. Create an App of type <b>Business</b>. Add the <b>WhatsApp</b> product. Note down your <b>Meta App ID</b> and <b>App Secret</b>.
                </p>
              </div>

              {/* Step 3 */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs">3</span>
                  <span>Register Phone Number & Set 6-Digit PIN (Number Migration Rule)</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 pl-8 leading-relaxed">
                  <b>CRITICAL RULE:</b> The phone number used for the Cloud API <b>cannot be actively registered on the consumer WhatsApp or WhatsApp Business mobile apps</b>. If it is currently on your phone, you must open WhatsApp on your phone &gt; Settings &gt; Account &gt; Delete My Account before registering it with Meta Cloud API. Verify ownership via SMS/Voice OTP and configure your 6-digit registration PIN.
                </p>
              </div>

              {/* Step 4 */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs">4</span>
                  <span>Generate Permanent System User Token & Webhook Setup</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 pl-8 leading-relaxed">
                  In Meta Business Settings &gt; Users &gt; System Users, create an Admin System User. Grant <code>whatsapp_business_messaging</code> and <code>whatsapp_business_management</code> permissions. Generate a permanent token (Never Expire). Enter this token in the Owner-only <b>WhatsApp Config</b> page in this portal.
                </p>
              </div>

              {/* Step 5 */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs">5</span>
                  <span>24-Hour Customer Service Window & Conversation Billing</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 pl-8 leading-relaxed">
                  When a customer messages you, a 24-hour customer window opens. During this window, you can exchange free-form text and media. Once the window closes, only approved <b>WhatsApp Templates</b> can be sent. Meta charges conversation-based pricing (per-message) categorized into Marketing, Utility, and Authentication.
                </p>
              </div>
            </div>
          </div>

          {/* META ERROR CODES TROUBLESHOOTING TABLE */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              <span>Meta WhatsApp Cloud API Error Code Reference</span>
            </h2>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold">
                    <th className="pb-3 w-28">Error Code</th>
                    <th className="pb-3 w-48">Description</th>
                    <th className="pb-3">Diagnosis & Immediate Fix</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  <tr>
                    <td className="py-3 font-mono font-bold text-amber-600">131049</td>
                    <td className="py-3 font-semibold">Ecosystem Engagement Restriction</td>
                    <td className="py-3 text-slate-600 dark:text-slate-400">
                      Marketing message blocked by Meta user protection limits or sent to a US (+1) number. Switch to Utility template or wait for user to initiate.
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 font-mono font-bold text-rose-600">131047</td>
                    <td className="py-3 font-semibold">24h Customer Window Closed</td>
                    <td className="py-3 text-slate-600 dark:text-slate-400">
                      Cannot send free-form message. You must dispatch an approved WhatsApp Template to reopen the window.
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 font-mono font-bold text-rose-600">131026</td>
                    <td className="py-3 font-semibold">Message Undeliverable</td>
                    <td className="py-3 text-slate-600 dark:text-slate-400">
                      Phone number is not registered on WhatsApp, or recipient has blocked your WhatsApp Business account.
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 font-mono font-bold text-blue-600">132000</td>
                    <td className="py-3 font-semibold">Template Does Not Exist</td>
                    <td className="py-3 text-slate-600 dark:text-slate-400">
                      Template name or language code does not match any approved template on your WABA.
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 font-mono font-bold text-amber-600">130429</td>
                    <td className="py-3 font-semibold">Rate Limit / Tier Exceeded</td>
                    <td className="py-3 text-slate-600 dark:text-slate-400">
                      Phone tier limit reached (e.g. 1K messages/24h). Distribute dispatch through queue or upgrade tier.
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 font-mono font-bold text-purple-600">131042</td>
                    <td className="py-3 font-semibold">Payment Method Required</td>
                    <td className="py-3 text-slate-600 dark:text-slate-400">
                      Meta Business Manager payment method missing or billing credit card expired.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

