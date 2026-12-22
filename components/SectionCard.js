// Card with a title, a short description and the SQL feature it demonstrates
export default function SectionCard({ title, description, sqlTags = [], children }) {
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {sqlTags.map((t) => (
            <span key={t} className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
              {t}
            </span>
          ))}
        </div>
      </div>
      {children}
    </section>
  );
}
