"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

type HelpTopic = {
  key: string;
  title: string;
  answer: string;
  actionLabel?: string;
  action?: "publicHouses" | "retry" | "support";
};

const TOPICS: HelpTopic[] = [
  {
    key: "forgot-password",
    title: "I forgot my password",
    answer:
      "Please confirm your registered email or phone number. For security, password reset should be handled through TPOMIS support or the account administrator.",
    actionLabel: "Contact support",
    action: "support",
  },
  {
    key: "login-error",
    title: "Login is not working",
    answer:
      "Check that your email and password are correct. Also make sure you are using the account created for your role: Tenant, Landlord, Officer or Admin.",
    actionLabel: "Try login again",
    action: "retry",
  },
  {
    key: "network-error",
    title: "Network / server error",
    answer:
      "This usually means the TPOMIS server is not reachable. Please confirm your internet connection or ask the system administrator to confirm the backend service is running.",
    actionLabel: "Try again",
    action: "retry",
  },
  {
    key: "tenant-landlord",
    title: "Am I Tenant or Landlord?",
    answer:
      "Tenants use TPOMIS to browse verified houses, submit rental requests and track approval status. Landlords use TPOMIS to manage properties, units and tenant requests.",
  },
  {
    key: "nida-nin",
    title: "NIDA / NIN issue",
    answer:
      "Please ensure your NIDA/NIN is entered exactly as issued. If verification fails, the Registry/Support team may need to review the record or confirm the national identity source.",
    actionLabel: "Contact support",
    action: "support",
  },
  {
    key: "view-houses",
    title: "View verified houses",
    answer:
      "You can browse verified available houses through the public listings page before completing login or registration.",
    actionLabel: "Open public houses",
    action: "publicHouses",
  },
];

export default function LoginAssistant() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<HelpTopic | null>(null);

  const shouldShow = useMemo(() => {
    return pathname === "/" || pathname === "/login";
  }, [pathname]);

  if (!shouldShow) return null;

  function handleAction(topic: HelpTopic) {
    if (topic.action === "publicHouses") {
      router.push("/tz-public-listings");
      return;
    }

    if (topic.action === "retry") {
      setOpen(false);
      setSelected(null);
      return;
    }

    if (topic.action === "support") {
      setSelected({
        ...topic,
        answer:
          topic.answer +
          " Support desk: please contact the TPOMIS administrator or registry help desk assigned to your council/region.",
      });
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-[9998] flex items-center gap-2 rounded-full bg-cyan-500 px-5 py-4 text-sm font-extrabold text-white shadow-2xl shadow-cyan-900/40 transition hover:scale-[1.03] hover:bg-cyan-400"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-xs">AI</span>
        Need help?
      </button>

      {open ? (
        <div className="fixed inset-0 z-[9999] flex items-end justify-end bg-black/45 p-4 backdrop-blur-sm sm:p-6">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-700 bg-slate-950 shadow-2xl">
            <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950 p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.25em] text-cyan-300">
                    TPOMIS Login Assistant
                  </p>
                  <h2 className="mt-2 text-xl font-black text-white">
                    How can I help you login?
                  </h2>
                  <p className="mt-1 text-sm text-slate-300">
                    Quick guidance for tenants, landlords and officers.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setSelected(null);
                  }}
                  className="rounded-full border border-white/10 bg-white/10 px-3 py-2 text-sm font-black text-white hover:bg-white/20"
                >
                  X
                </button>
              </div>
            </div>

            <div className="max-h-[68vh] overflow-y-auto p-5">
              {!selected ? (
                <div className="space-y-3">
                  {TOPICS.map((topic) => (
                    <button
                      key={topic.key}
                      type="button"
                      onClick={() => setSelected(topic)}
                      className="w-full rounded-2xl border border-slate-800 bg-slate-900 p-4 text-left transition hover:border-cyan-700 hover:bg-slate-800"
                    >
                      <p className="font-extrabold text-white">{topic.title}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-400">
                        Tap to get guided help
                      </p>
                    </button>
                  ))}
                </div>
              ) : (
                <div>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="mb-4 text-sm font-bold text-cyan-300 hover:text-cyan-200"
                  >
                    ← Back to topics
                  </button>

                  <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                    <p className="text-lg font-black text-white">{selected.title}</p>
                    <p className="mt-3 text-sm leading-6 text-slate-300">{selected.answer}</p>

                    {selected.actionLabel ? (
                      <button
                        type="button"
                        onClick={() => handleAction(selected)}
                        className="mt-5 rounded-xl bg-cyan-500 px-4 py-3 text-sm font-black text-white hover:bg-cyan-400"
                      >
                        {selected.actionLabel}
                      </button>
                    ) : null}
                  </div>

                  <div className="mt-4 rounded-2xl border border-cyan-900/50 bg-cyan-950/40 p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                      Tip
                    </p>
                    <p className="mt-2 text-sm leading-6 text-slate-300">
                      For demo/testing, make sure backend is running and your account status is ACTIVE.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
