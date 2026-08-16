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

type SupportForm = {
  name: string;
  contact: string;
  role: string;
  issueType: string;
  message: string;
};

const TOPICS: HelpTopic[] = [
  {
    key: "forgot-password",
    title: "I forgot my password",
    short: "Password reset",
    answer:
      "For security, password reset should be handled by TPOMIS support or your account administrator. I can prepare a support request for you.",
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
    actionLabel: "Contact support",
    action: "support",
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

const EMPTY_SUPPORT_FORM: SupportForm = {
  name: "",
  contact: "",
  role: "Tenant",
  issueType: "Login issue",
  message: "",
};

export default function LoginAssistant() {
  const pathname = usePathname();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [activeTopic, setActiveTopic] = useState<HelpTopic | null>(null);
  const [supportMode, setSupportMode] = useState(false);
  const [supportForm, setSupportForm] = useState<SupportForm>(EMPTY_SUPPORT_FORM);
  const [ticketRef, setTicketRef] = useState("");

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
    setSupportMode(false);
    setTicketRef("");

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
    setSupportMode(false);
    setTicketRef("");
    setSupportForm(EMPTY_SUPPORT_FORM);
    setTyping(false);
    setMessages([
      {
        from: "bot",
        text: "Hello, I am TPOMIS Login Assistant. Choose an issue below and I will guide you.",
      },
    ]);
  }

  function startSupportFlow(topic?: HelpTopic | null) {
    setSupportMode(true);
    setTicketRef("");

    setSupportForm((current) => ({
      ...current,
      issueType:
        topic?.key === "forgot-password"
          ? "Password reset"
          : topic?.key === "network-error"
          ? "Network / server error"
          : topic?.key === "nida-nin"
          ? "NIDA / NIN issue"
          : "Login issue",
      message: topic?.title ? `Issue selected: ${topic.title}` : current.message,
    }));

    setMessages((current) => [
      ...current,
      {
        from: "bot",
        text: "Please fill the support request form below. This will prepare a ticket reference for TPOMIS support follow-up.",
      },
    ]);
  }

  function submitSupportTicket() {
    const missingFields = [];

    if (!supportForm.name.trim()) missingFields.push("Name");
    if (!supportForm.contact.trim()) missingFields.push("Phone/Email");
    if (!supportForm.message.trim()) missingFields.push("Message");

    if (missingFields.length) {
      setMessages((current) => [
        ...current,
        {
          from: "bot",
          text: `Please complete: ${missingFields.join(", ")}.`,
        },
      ]);
      return;
    }

    const now = new Date();
    const ref = `TPOMIS-SUP-${now.getFullYear()}-${String(now.getTime()).slice(-6)}`;

    setTicketRef(ref);
    setSupportMode(false);

    setMessages((current) => [
      ...current,
      {
        from: "user",
        text: `Support request submitted: ${supportForm.issueType}`,
      },
      {
        from: "bot",
        text:
          `Support request prepared successfully.\n\n` +
          `Reference: ${ref}\n` +
          `Name: ${supportForm.name}\n` +
          `Contact: ${supportForm.contact}\n` +
          `Role: ${supportForm.role}\n` +
          `Issue: ${supportForm.issueType}\n\n` +
          `Please share this reference with the TPOMIS support/registry desk. Backend ticket saving can be enabled in the next phase.`,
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
      startSupportFlow(topic);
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

            <div className="max-h-[72vh] overflow-y-auto p-5">
              <div className="space-y-3">
                {messages.map((message, index) => (
                  <div
                    key={`${message.from}-${index}`}
                    className={
                      message.from === "bot"
                        ? "mr-8 whitespace-pre-line rounded-2xl border border-slate-800 bg-slate-900 p-4 text-sm leading-6 text-slate-200"
                        : "ml-8 whitespace-pre-line rounded-2xl bg-cyan-500 p-4 text-sm font-bold leading-6 text-white"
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

              {activeTopic?.actionLabel && !typing && !supportMode ? (
                <button
                  type="button"
                  onClick={() => handleAction(activeTopic)}
                  className="mt-5 rounded-xl bg-cyan-500 px-4 py-3 text-sm font-black text-white hover:bg-cyan-400"
                >
                  {activeTopic.actionLabel}
                </button>
              ) : null}

              {supportMode ? (
                <div className="mt-5 rounded-2xl border border-cyan-900/60 bg-cyan-950/30 p-4">
                  <p className="text-sm font-black text-white">Support request draft</p>
                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    Fill these details to prepare a support ticket reference.
                  </p>

                  <div className="mt-4 space-y-3">
                    <input
                      value={supportForm.name}
                      onChange={(event) =>
                        setSupportForm((current) => ({ ...current, name: event.target.value }))
                      }
                      placeholder="Full name"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                    />

                    <input
                      value={supportForm.contact}
                      onChange={(event) =>
                        setSupportForm((current) => ({ ...current, contact: event.target.value }))
                      }
                      placeholder="Phone or email"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                    />

                    <select
                      value={supportForm.role}
                      onChange={(event) =>
                        setSupportForm((current) => ({ ...current, role: event.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                    >
                      <option>Tenant</option>
                      <option>Landlord</option>
                      <option>Officer</option>
                      <option>Admin</option>
                      <option>Other</option>
                    </select>

                    <select
                      value={supportForm.issueType}
                      onChange={(event) =>
                        setSupportForm((current) => ({ ...current, issueType: event.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                    >
                      <option>Login issue</option>
                      <option>Password reset</option>
                      <option>Network / server error</option>
                      <option>NIDA / NIN issue</option>
                      <option>Account role issue</option>
                      <option>Other</option>
                    </select>

                    <textarea
                      value={supportForm.message}
                      onChange={(event) =>
                        setSupportForm((current) => ({ ...current, message: event.target.value }))
                      }
                      placeholder="Describe the issue"
                      rows={4}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                    />

                    <button
                      type="button"
                      onClick={submitSupportTicket}
                      className="w-full rounded-xl bg-cyan-500 px-4 py-3 text-sm font-black text-white hover:bg-cyan-400"
                    >
                      Prepare support ticket
                    </button>

                    <button
                      type="button"
                      onClick={() => setSupportMode(false)}
                      className="w-full rounded-xl border border-slate-700 px-4 py-3 text-sm font-bold text-slate-300 hover:bg-slate-900"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}

              {ticketRef ? (
                <div className="mt-5 rounded-2xl border border-emerald-800 bg-emerald-950/30 p-4">
                  <p className="text-xs font-black uppercase tracking-wider text-emerald-300">
                    Ticket prepared
                  </p>
                  <p className="mt-2 text-lg font-black text-white">{ticketRef}</p>
                </div>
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
                      disabled={typing || supportMode}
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
