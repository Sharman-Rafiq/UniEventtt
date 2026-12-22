// Simple table for report views: columns = [{ key, label, render? }]
export default function DataTable({ columns, rows, empty = "No data yet." }) {
  if (!rows || rows.length === 0) {
    return <p className="p-6 text-sm text-slate-500">{empty}</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500">
            {columns.map((c) => (
              <th key={c.key} className="px-5 py-3 font-semibold">{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, i) => (
            <tr key={i} className="text-slate-700 hover:bg-slate-50/70">
              {columns.map((c) => (
                <td key={c.key} className="px-5 py-3">
                  {c.render ? c.render(row) : row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
