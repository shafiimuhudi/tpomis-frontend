"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

type HelpAction = "publicHouses" | "retry" | "support";

type HelpTopic = {
  key: string;
  title: string;
  short: string;
  answer: string;
  actionLabel?: string;
  action?: HelpAction;
};

type ChatMessage = {
  from: "bot" | "user";
  text: string;
};

const TOPICS: HelpTopic[] = [
  {
    key: "forgot-password",
    title: "I forgot my password",
    short: "Password reset",
    answer:
      "For security, password reset should be handled by TPOMIS support or your account administrator. Confirm the registered email/phone used during account creation.",
    actionLabel: "Contact support",
    action: "support",
  },
  {
    key: "login-error",
    title: "Login is not working",
    short: "Check login details",
    answer:
      "Please confirm your email, password, account role and account status. Tenant, Landlord, Officer and Admin accounts may have different access permissions.",
    actionLabel: "Try login again",
    action: "retry",
  },
  {
    key: "network-error",
    title: "Network / server error",
    short: "Server connection",
    answer:
      "This means the TPOMIS server is not reachable from your device. Confirm internet access, backend service status and correct system URL.",
    actionLabel: "Try again",
    action: "retry",
  },
  {
    key: "tenant-landlord",
    title: "Am I Tenant or Landlord?",
    short: "Role guidance",
    answer:
      "Tenants browse verified houses, submit rental requests and track approval. Landlords manage properties, units, tenant requests and occupancy actions.",
  },
  {
    key: "nida-nin",
    title: "NIDA / NIN issue",
    short: "Identity verification",
    answer:
      "Enter your NIDA/NIN exactly as issued. If verification fails, Registry/Support may need to confirm the identity source or review the record.",
    actionLabel: "Contact support",
    action: "support",
  },
  {
    key: "view-houses",
    title: "View verified houses",
    short: "Browse public listings",
    answer:
      "You can browse verified available houses through the public listings page before completing login or registration.",
    actionLabel: "Open verified houses",
    action: "publicHouses",
  },
];

export default function LoginAssistant() {
  const pathname = usePathname();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [activeTopic, setActiveTopic] = useState<HelpTopic | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      from: "bot",
      text: "Hello, I am TPOMIS Login Assistant. Choose an issue below and I will guide you.",
    },
  ]);

  const shouldShow = useMemo(() => {
    return pathname === "/" || pathname === "/login";
  }, [pathname]);

  if (!shouldShow) return null;

  function chooseTopic(topic: HelpTopic) {
    setActiveTopic(topic);

    setMessages((current) => [
      ...current,
      { from: "user", text: topic.title },
    ]);

    setTyping(true);

    window.setTimeout(() => {
      setMessages((current) => [
        ...current,
        { from: "bot", text: topic.answer },
      ]);
      setTyping(false);
    }, 650);
  }

  function resetChat() {
    setActiveTopic(null);
    setTyping(false);
    setMessages([
      {
        from: "bot",
        text: "Hello, I am TPOMIS Login Assistant. Choose an issue below and I will guide you.",
      },
    ]);
  }

  function handleAction(topic: HelpTopic) {
    if (topic.action === "publicHouses") {
      router.push("/tz-public-listings");
      return;
    }

    if (topic.action === "retry") {
      setOpen(false);
      setActiveTopic(null);
      return;
    }

    if (topic.action === "support") {
      setMessages((current) => [
        ...current,
        {
          from: "bot",
          text:
            "Support note prepared. Please contact the assigned Registry/TPOMIS support desk for your council or region. For demo, confirm the backend is running and account status is ACTIVE.",
        },
      ]);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-[9998] flex items-center gap-2 rounded-full bg-cyan-500 px-5 py-4 text-sm font-extrabold text-white shadow-2xl shadow-cyan-900/40 transition hover:scale-[1.03] hover:bg-cyan-400"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-xs">
          AI
        </span>
        Need help?
      </button>

      {open ? (
        <div className="fixed inset-0 z-[9999] flex items-end justify-end bg-black/45 p-4 backdrop-blur-sm sm:p-6">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-700 bg-slate-950 shadow-2xl">
            <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950 p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.25em] text-cyan-300">
                    TPOMIS LOGIN ASSISTANT
                  </p>
                  <h2 className="mt-2 text-xl font-black text-white">
                    How can I help you login?
                  </h2>
                  <p className="mt-1 text-sm text-slate-300">
                    Guided help for tenants, landlords and officers.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    resetChat();
                  }}
                  className="rounded-full border border-white/10 bg-white/10 px-3 py-2 text-sm font-black text-white hover:bg-white/20"
                >
                  X
                </button>
              </div>
            </div>

            <div className="max-h-[68vh] overflow-y-auto p-5">
              <div className="space-y-3">
                {messages.map((message, index) => (
                  <div
                    key={`${message.from}-${index}`}
                    className={
                      message.from === "bot"
                        ? "mr-8 rounded-2xl border border-slate-800 bg-slate-900 p-4 text-sm leading-6 text-slate-200"
                        : "ml-8 rounded-2xl bg-cyan-500 p-4 text-sm font-bold leading-6 text-white"
                    }
                  >
                    {message.text}
                  </div>
                ))}

                {typing ? (
                  <div className="mr-8 inline-flex items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900 px-4 py-3 text-sm text-slate-300">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-300" />
                    TPOMIS Assistant is typing...
                  </div>
                ) : null}
              </div>

              {activeTopic?.actionLabel && !typing ? (
                <button
                  type="button"
                  onClick={() => handleAction(activeTopic)}
                  className="mt-5 rounded-xl bg-cyan-500 px-4 py-3 text-sm font-black text-white hover:bg-cyan-400"
                >
                  {activeTopic.actionLabel}
                </button>
              ) : null}

              <div className="mt-6 border-t border-slate-800 pt-4">
                <p className="mb-3 text-xs font-black uppercase tracking-wider text-slate-500">
                  Quick help topics
                </p>

                <div className="grid grid-cols-1 gap-3">
                  {TOPICS.map((topic) => (
                    <button
                      key={topic.key}
                      type="button"
                      onClick={() => chooseTopic(topic)}
                      disabled={typing}
                      className="rounded-2xl border border-slate-800 bg-slate-900 p-4 text-left transition hover:border-cyan-700 hover:bg-slate-800 disabled:opacity-60"
                    >
                      <p className="font-extrabold text-white">{topic.title}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-400">
                        {topic.short}
                      </p>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={resetChat}
                  className="mt-4 text-sm font-bold text-cyan-300 hover:text-cyan-200"
                >
                  Reset conversation
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
