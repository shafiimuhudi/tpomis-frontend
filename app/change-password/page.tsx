"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";

import { apiFetch } from "@/lib/api";
import { clearAuth, getAuthUser, getToken, saveAuth } from "@/lib/auth";

export default function ChangePasswordPage() {
  const router = useRouter();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [message, setMessage] = useState<{
  type: "success" | "error" | "info";
  text: string;
  } | null>(null);

  useEffect(() => {
  const token = getToken();
  const user = getAuthUser();

  if (!token || !user) {
  router.replace("/");
  return;
  }

  setCheckingAuth(false);
  }, [router]);

  async function submitChangePassword(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault();
  setMessage(null);

  if (!currentPassword.trim()) {
  setMessage({
  type: "error",
  text: "Current temporary password is required.",
  });
  return;
  }

  if (newPassword.length < 8) {
  setMessage({
  type: "error",
  text: "New password must be at least 8 characters.",
  });
  return;
  }

  if (newPassword !== confirmPassword) {
  setMessage({
  type: "error",
  text: "New password and confirmation do not match.",
  });
  return;
  }

  if (currentPassword === newPassword) {
  setMessage({
  type: "error",
  text: "New password must be different from the temporary password.",
  });
  return;
  }

  setLoading(true);

  try {
  const response = await apiFetch<any>("/auth/change-password", {
  method: "POST",
  body: JSON.stringify({
  currentPassword,
  newPassword,
  }),
  } as any);

  /**
  * Project compatibility:
  * Your current lib/auth.ts exports saveAuth, not setAuth.
  * Expected backend response:
  * {
  *  accessToken: "...",
  *  user: { ..., mustChangePassword: false }
  * }
  */
  if (response?.accessToken && response?.user) {
  saveAuth({
  accessToken: response.accessToken,
  user: {
  ...response.user,
  mustChangePassword: false,
  },
  });
  } else {
  const existingUser = getAuthUser();

  if (existingUser) {
  saveAuth({
  accessToken: getToken() || "",
  user: {
  ...existingUser,
  mustChangePassword: false,
  emailVerified: true,
  },
  });
  }
  }

  setMessage({
  type: "success",
  text: "Password changed successfully. Redirecting to dashboard...",
  });

  setTimeout(() => {
  router.replace("/dashboard");
  }, 700);
  } catch (error: any) {
  const errorMessage =
  error?.response?.message ||
  error?.response?.data?.message ||
  error?.data?.message ||
  error?.message ||
  "Failed to change password. Please try again.";

  setMessage({
  type: "error",
  text: Array.isArray(errorMessage)
  ? errorMessage.join(", ")
  : String(errorMessage),
  });
  } finally {
  setLoading(false);
  }
  }

  function logout() {
  clearAuth();
  router.replace("/");
  }

  if (checkingAuth) {
  return (
  <main className="flex min-h-screen items-center justify-center bg-[var(--tp-shell-bg)] text-white">
  Loading...
  </main>
  );
  }

  return (
  <main className="min-h-screen bg-[var(--tp-shell-bg)] px-4 py-10 text-white">
  <div className="mx-auto flex min-h-[calc(100vh-80px)] max-w-6xl items-center justify-center">
  <div className="grid w-full overflow-hidden rounded-[34px] bg-[var(--tp-card-row)] shadow-2xl ring-1 ring-white/[0.07] lg:grid-cols-[0.95fr_1.05fr]">
  <section className="relative hidden min-h-[640px] bg-[var(--tp-card-row)] p-10 lg:block">
  <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(13,145,156,0.28),transparent_35%),radial-gradient(circle_at_bottom_right,rgba(20,184,166,0.18),transparent_35%)]" />

  <div className="relative z-10 flex h-full flex-col justify-between">
  <div>
  <div className="inline-flex h-12 items-center rounded-2xl bg-[#0d919c] px-4 text-sm font-black tracking-[0.22em] text-white">
  TPOMS
  </div>

  <h1 className="mt-10 text-4xl font-black leading-tight">
  Secure your
  <span className="block text-[#12d7e6]">tenant account</span>
  </h1>

  <p className="mt-5 max-w-md text-sm leading-7 text-[#aeb8b8]">
  This is a first-login security step. Replace the temporary
  password sent to your email or printed by the registration
  officer before accessing the tenant dashboard.
  </p>
  </div>

  <div className="rounded-[26px] border border-white/[0.08] bg-white/[0.04] p-6">
  <div className="flex items-center gap-4">
  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-300">
  <ShieldCheck size={26} />
  </div>

  <div>
  <p className="text-sm font-black uppercase tracking-[0.18em] text-[#9fb8c9]">
  First Login Required
  </p>
  <p className="mt-1 text-sm text-[#aeb8b8]">
  New password must be private and different from the
  temporary password.
  </p>
  </div>
  </div>
  </div>
  </div>
  </section>

  <section className="p-7 sm:p-10 lg:p-12">
  <div className="mx-auto max-w-lg">
  <div className="flex h-16 w-16 items-center justify-center rounded-[22px] bg-[#0d919c]/20 text-[#12d7e6]">
  <LockKeyhole size={30} />
  </div>

  <h2 className="mt-8 text-3xl font-black">Change Password</h2>

  <p className="mt-3 text-sm leading-7 text-[#aeb8b8]">
  Enter your temporary password and create a new secure password.
  After successful change, you will be redirected to your
  dashboard.
  </p>

  {message && (
  <div
  className={`mt-6 rounded-[18px] px-5 py-4 text-sm font-bold ${
  message.type === "success"
  ? "bg-emerald-500/10 text-emerald-300 ring-1 ring-emerald-500/20"
  : message.type === "info"
  ? "bg-cyan-500/10 text-cyan-300 ring-1 ring-cyan-500/20"
  : "bg-red-500/10 text-red-300 ring-1 ring-red-500/20"
  }`} > {message.text}
  </div>
  )}

  <form onSubmit={submitChangePassword} className="mt-8 space-y-5">
  <PasswordField
  label="Current / Temporary Password"
  value={currentPassword}
  show={showCurrent}
  setShow={setShowCurrent}
  onChange={setCurrentPassword}
  placeholder="Enter temporary password"
  />

  <PasswordField
  label="New Password"
  value={newPassword}
  show={showNew}
  setShow={setShowNew}
  onChange={setNewPassword}
  placeholder="Create new password"
  />

  <PasswordField
  label="Confirm New Password"
  value={confirmPassword}
  show={showConfirm}
  setShow={setShowConfirm}
  onChange={setConfirmPassword}
  placeholder="Confirm new password"
  />

  <button
  type="submit"
  disabled={loading}
  className="mt-2 h-13 w-full rounded-[18px] bg-[#0d919c] px-5 py-4 text-sm font-black text-white shadow-lg shadow-cyan-950/25 transition hover:bg-[#0aa6b3] disabled:cursor-not-allowed disabled:opacity-60" > {loading ? "Updating Password..." : "Change Password"}
  </button>
  </form>

  <button
  type="button"
  onClick={logout}
  className="mt-5 w-full rounded-[18px] bg-[var(--tp-control-surface)] px-5 py-4 text-sm font-black text-[#d7dddb] transition hover:bg-[var(--tp-control-hover)]" > Logout and return to login
  </button>
  </div>
  </section>
  </div>
  </div>
  </main>
  );
}

function PasswordField({
  label,
  value,
  show,
  setShow,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  show: boolean;
  setShow: (next: boolean) => void;
  onChange: (next: string) => void;
  placeholder: string;
}) {
  return (
  <label className="grid gap-2">
  <span className="text-xs font-black uppercase tracking-[0.16em] text-[#9fb8c9]">
  {label}
  </span>

  <div className="relative">
  <input
  type={show ? "text" : "password"}
  value={value}
  onChange={(event) => onChange(event.target.value)}
  placeholder={placeholder}
  className="h-14 w-full rounded-[18px] border border-white/[0.08] bg-[var(--tp-card-row)] px-4 pr-14 text-sm font-bold text-white outline-none placeholder:text-[#68737c] focus:border-[#12d7e6]/60"
  />

  <button
  type="button"
  onClick={() => setShow(!show)}
  className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-[#9ca3af] hover:bg-white/[0.06] hover:text-white" > {show ? <EyeOff size={18} /> : <Eye size={18} />}
  </button>
  </div>
  </label>
  );
}
