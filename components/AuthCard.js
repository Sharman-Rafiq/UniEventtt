// Shared two-column layout for the Login and Signup pages
export default function AuthCard({ title, subtitle, children }) {
  return (
    <div className="mx-auto grid max-w-4xl overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-xl md:grid-cols-2">
      <div className="relative hidden md:flex flex-col justify-between bg-gradient-to-br from-brand-900 via-brand-700 to-fuchsia-700 p-10 text-white">
        <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
        <div className="relative">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/15 text-xl font-bold">U</span>
          <h2 className="mt-6 text-3xl font-extrabold leading-tight">
            Never miss a <br /> campus event again.
          </h2>
          <p className="mt-3 text-indigo-100 text-sm">
            Seminars, workshops, sports and cultural events at UMT, all in one place.
          </p>
        </div>
        <p className="relative text-xs text-indigo-200">University of Management and Technology</p>
      </div>

      <div className="p-8 sm:p-10">
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}
