import Link from "next/link";

const features = [
  {
    icon: "🎓",
    title: "One account, every role",
    text: "Students, organizers and admins sign in with their university email.",
  },
  {
    icon: "📅",
    title: "Post events in minutes",
    text: "Societies create events with venue, time, category and seat limit.",
  },
  {
    icon: "✅",
    title: "Register in one click",
    text: "Live seat counts, no double booking, cancel any time.",
  },
];

const portals = [
  {
    icon: "🎓",
    title: "Student Portal",
    text: "Browse upcoming events and register in one click.",
    href: "/login?as=student",
    button: "Student Login",
    color: "from-brand-500 to-brand-700",
  },
  {
    icon: "🧑‍💼",
    title: "Organizer Portal",
    text: "Create events for your society and see who is coming.",
    href: "/login?as=organizer",
    button: "Organizer Login",
    color: "from-sky-500 to-indigo-600",
  },
  {
    icon: "🛡️",
    title: "Admin Portal",
    text: "Manage users, roles, societies and every event.",
    href: "/login?as=admin",
    button: "Admin Login",
    color: "from-fuchsia-500 to-rose-500",
  },
];

export default function Home() {
  return (
    <div className="space-y-16">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-900 via-brand-700 to-fuchsia-700 px-6 py-16 sm:px-12 sm:py-20 text-white shadow-xl">
        <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-24 left-1/3 h-72 w-72 rounded-full bg-fuchsia-400/20 blur-3xl" />

        <div className="relative max-w-2xl">
          <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide">
            UMT · University Event Management
          </span>
          <h1 className="mt-5 text-4xl sm:text-5xl font-extrabold leading-tight">
            Every campus event, <span className="text-fuchsia-200">in one place.</span>
          </h1>
          <p className="mt-4 text-lg text-indigo-100">
            Discover seminars, workshops, sports and cultural events at UMT, and save your seat in a
            few clicks.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/events"
              className="rounded-xl bg-white px-6 py-3 text-sm font-bold text-brand-700 shadow-lg transition hover:bg-indigo-50"
            >
              Browse Events →
            </Link>
            <Link
              href="/signup"
              className="rounded-xl border border-white/40 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/10"
            >
              Create Account
            </Link>
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-extrabold text-slate-900">Choose your portal</h2>
        <p className="mt-1 text-slate-600">One account for everyone. Your role decides which portal opens.</p>
        <div className="mt-6 grid gap-5 sm:grid-cols-3">
          {portals.map((p) => (
            <div key={p.title} className="card flex flex-col overflow-hidden transition hover:-translate-y-1 hover:shadow-lg">
              <div className={`h-2 bg-gradient-to-r ${p.color}`} />
              <div className="flex flex-1 flex-col p-6">
                <div className="text-4xl">{p.icon}</div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">{p.title}</h3>
                <p className="mt-1 flex-1 text-sm text-slate-600">{p.text}</p>
                <Link href={p.href} className="btn-primary mt-6 w-full">
                  {p.button} →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-3">
        {features.map((f) => (
          <div key={f.title} className="card p-6 transition hover:-translate-y-1 hover:shadow-md">
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-50 text-2xl">{f.icon}</div>
            <h3 className="mt-4 font-bold text-slate-900">{f.title}</h3>
            <p className="mt-1 text-sm text-slate-600">{f.text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
