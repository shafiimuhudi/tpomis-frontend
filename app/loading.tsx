export default function Loading() {
  return (
  <main className="min-h-screen bg-[var(--tp-shell-bg)] px-6 py-8 text-[#d7dddb]">
  <div className="mx-auto max-w-[1500px] space-y-6">
  <div className="h-16 animate-pulse rounded-[28px] border border-white/[0.06] bg-[var(--tp-card-row)]" />

  <section className="grid gap-4 md:grid-cols-4">
  {Array.from({ length: 4 }).map((_, index) => (
  <div
  key={index}
  className="h-28 animate-pulse rounded-[26px] border border-white/[0.06] bg-[var(--tp-card-row)]"
  />
  ))}
  </section>

  <section className="rounded-[30px] border border-white/[0.06] bg-[var(--tp-card-row)] p-5">
  <div className="mb-5 h-10 w-64 animate-pulse rounded-2xl bg-[var(--tp-control-surface)]" />
  <div className="space-y-3">
  {Array.from({ length: 7 }).map((_, index) => (
  <div key={index} className="h-14 animate-pulse rounded-2xl bg-[var(--tp-card-row)]" />
  ))}
  </div>
  </section>
  </div>
  </main>
  );
}
