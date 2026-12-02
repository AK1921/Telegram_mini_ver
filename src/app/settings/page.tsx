"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { clearCachedPortalUser, usePortalUser } from "@/lib/client-session";
import { Building2, Lock, Users, CheckCircle2, AlertCircle, Trash2, UserPlus, UserCog } from "lucide-react";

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

export default function SettingsPage() {
  const { user } = usePortalUser();
  const [companyName, setCompanyName] = useState("");
  const [profileName, setProfileName] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profilePrefix, setProfilePrefix] = useState("+91");
  const [profilePhone, setProfilePhone] = useState("");
  const [teamUsers, setTeamUsers] = useState<any[]>([]);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Change own password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  // Add team user
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserRole, setNewUserRole] = useState("AGENT");

  // Reset user password
  const [resetUserId, setResetUserId] = useState("");
  const [resetPass, setResetPass] = useState("");

  const loadSettings = async () => {
    const res = await fetch("/api/settings");
    if (res.ok) {
      const data = await res.json();
      setCompanyName(data.organization?.name || "");
      setProfileName(data.profile?.name || user?.name || "");
      setProfileEmail(data.profile?.email || user?.email || "");
      const rawPhone = String(data.profile?.phoneNumber || "");
      if (rawPhone) {
        const matched = COUNTRY_PREFIXES.find((p) => rawPhone.startsWith(p.code));
        if (matched) {
          setProfilePrefix(matched.code);
          setProfilePhone(rawPhone.slice(matched.code.length));
        } else {
          setProfilePhone(rawPhone);
        }
      }
      setTeamUsers(data.users || []);
    }
  };

  useEffect(() => {
    if (user) loadSettings();
  }, [user]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const cleanPhone = profilePhone.trim();
    const fullPhone = cleanPhone
      ? cleanPhone.startsWith("+")
        ? cleanPhone
        : `${profilePrefix}${cleanPhone.replace(/\D/g, "")}`
      : "";
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_profile",
        name: profileName,
        email: profileEmail,
        phoneNumber: fullPhone,
      }),
    });
    const data = await res.json();
    if (!res.ok) setBanner({ type: "error", text: data.error });
    else {
      clearCachedPortalUser();
      setBanner({ type: "success", text: "Your name and email have been updated!" });
      loadSettings();
    }
  };

  const handleUpdateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_company", companyName }),
    });
    const data = await res.json();
    if (!res.ok) setBanner({ type: "error", text: data.error });
    else {
      clearCachedPortalUser();
      setBanner({ type: "success", text: "Company name updated!" });
      loadSettings();
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "change_password", currentPassword, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) setBanner({ type: "error", text: data.error });
    else {
      setCurrentPassword("");
      setNewPassword("");
      setBanner({ type: "success", text: "Your password has been changed!" });
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_user",
        name: newUserName,
        email: newUserEmail,
        password: newUserPassword,
        role: newUserRole,
      }),
    });
    const data = await res.json();
    if (!res.ok) setBanner({ type: "error", text: data.error });
    else {
      setNewUserName("");
      setNewUserEmail("");
      setNewUserPassword("");
      setBanner({ type: "success", text: "Team login created!" });
      loadSettings();
    }
  };

  const handleResetUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reset_user_password",
        targetUserId: resetUserId,
        newPassword: resetPass,
      }),
    });
    const data = await res.json();
    if (!res.ok) setBanner({ type: "error", text: data.error });
    else {
      setResetUserId("");
      setResetPass("");
      setBanner({ type: "success", text: "User password updated!" });
    }
  };

  const handleDeleteUser = async (targetUserId: string) => {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_user", targetUserId }),
    });
    if (res.ok) {
      setBanner({ type: "success", text: "User removed." });
      loadSettings();
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <Sidebar user={user} />
      <div className="flex-1 lg:pl-[var(--sidebar-w,240px)] flex flex-col min-w-0">
        <Header user={user} />
        <main className="p-6 max-w-5xl w-full mx-auto space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Portal Settings</h1>
            <p className="text-xs text-slate-500">
              Manage your company name, account password, and team user logins.
            </p>
          </div>

          {banner && (
            <div
              className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                banner.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                  : "bg-rose-50 border-rose-200 text-rose-700"
              }`}
            >
              {banner.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              <span>{banner.text}</span>
            </div>
          )}

          {/* Owner / Account Profile (Name & Email) */}
          <form
            onSubmit={handleUpdateProfile}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
          >
            <h2 className="font-bold text-sm flex items-center gap-2">
              <UserCog className="w-4 h-4 text-[#B26CFF]" /> Account Profile (Name, Email &amp; Phone)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="Full Name"
                className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
              />
              <input
                type="email"
                required
                value={profileEmail}
                onChange={(e) => setProfileEmail(e.target.value)}
                placeholder="Email Address"
                className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
              />
              <div className="flex rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
                <select
                  value={profilePrefix}
                  onChange={(e) => setProfilePrefix(e.target.value)}
                  className="px-2 py-2.5 bg-transparent border-r border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none"
                >
                  {COUNTRY_PREFIXES.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <input
                  type="tel"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="Phone Number"
                  className="flex-1 min-w-0 px-3 py-2.5 bg-transparent text-sm font-mono outline-none"
                />
              </div>
              <button type="submit" className="px-5 py-2.5 bg-[#B26CFF] hover:bg-[#9b4dff] text-white rounded-xl text-xs font-semibold">
                Save Profile
              </button>
            </div>
          </form>

          {/* Company Name (Owner) */}
          {user?.role === "OWNER" && (
            <form
              onSubmit={handleUpdateCompany}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
            >
              <h2 className="font-bold text-sm flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#B26CFF]" /> Company / Workspace Name
              </h2>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="flex-1 min-w-0 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
                <button
                  type="submit"
                  className="w-full sm:w-auto shrink-0 px-5 py-2.5 bg-[#B26CFF] hover:bg-[#9b4dff] text-white rounded-xl text-xs font-semibold"
                >
                  Save Company Name
                </button>
              </div>
            </form>
          )}

          {/* Change My Password */}
          <form
            onSubmit={handleChangePassword}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
          >
            <h2 className="font-bold text-sm flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#B26CFF]" /> Change My Password
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current Password"
                className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
              />
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New Password (min 6 chars)"
                className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
              />
              <button type="submit" className="px-5 py-2.5 bg-[#B26CFF] text-white rounded-xl text-xs font-semibold">
                Update Password
              </button>
            </div>
          </form>

          {/* Team Logins (Owner) */}
          {user?.role === "OWNER" && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <h2 className="font-bold text-sm flex items-center gap-2">
                <Users className="w-4 h-4 text-[#B26CFF]" /> Team Users &amp; Logins
              </h2>

              <form onSubmit={handleCreateUser} className="grid grid-cols-1 md:grid-cols-5 gap-2">
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="Full Name"
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
                <input
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="Email"
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  placeholder="Password"
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value)}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                >
                  <option value="AGENT">AGENT</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
                <button
                  type="submit"
                  className="px-3 py-2 bg-[#B26CFF] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1"
                >
                  <UserPlus className="w-3.5 h-3.5" /> Add User
                </button>
              </form>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {teamUsers.map((u) => (
                  <div key={u.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {u.name} <span className="ml-1.5 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 text-[10px]">{u.role}</span>
                      </p>
                      <p className="text-slate-400">{u.email}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setResetUserId(u.id)}
                        className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded-lg font-semibold"
                      >
                        Reset Password
                      </button>
                      {u.role !== "OWNER" && (
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u.id)}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {resetUserId && (
                <form onSubmit={handleResetUserPassword} className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={resetPass}
                    onChange={(e) => setResetPass(e.target.value)}
                    placeholder="Enter new password for selected user..."
                    className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                  />
                  <button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold">
                    Save Password
                  </button>
                  <button type="button" onClick={() => setResetUserId("")} className="px-3 py-2 text-xs text-slate-500">
                    Cancel
                  </button>
                </form>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

