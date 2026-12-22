"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import DataTable from "@/components/DataTable";
import SectionCard from "@/components/SectionCard";

// Reads three views from database/04_queries_views.sql
const analytics = supabase.schema("analytics");

function formatDate(value) {
  return new Date(value).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" });
}

export default function AnalyticsPage() {
  const [summary, setSummary] = useState(null);
  const [noRegs, setNoRegs] = useState([]);
  const [tree, setTree] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      const [sum, empty, cats] = await Promise.all([
        analytics.from("v_dashboard_summary").select("*").single(),
        analytics.from("v_events_without_registrations").select("*"),
        analytics.from("v_category_tree").select("*"),
      ]);

      const firstError = sum.error || empty.error || cats.error;
      if (firstError) setError(firstError.message);

      setSummary(sum.data);
      setNoRegs(empty.data || []);
      setTree(cats.data || []);
      setLoading(false);
    }
    load();
  }, []);

  const stats = summary
    ? [
        { label: "Total events", value: summary.total_events, icon: "📅" },
        { label: "Upcoming events", value: summary.upcoming_events, icon: "🚀" },
        { label: "Active registrations", value: summary.active_registrations, icon: "🎟️" },
        { label: "Students registered", value: `${summary.students_registered} / ${summary.total_students}`, icon: "🎓" },
        { label: "Seats offered", value: summary.seats_offered, icon: "💺" },
        { label: "Seat fill rate", value: `${summary.seat_fill_rate}%`, icon: "📈" },
      ]
    : [];

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">Analytics</p>
        <h1 className="mt-1 text-3xl sm:text-4xl font-extrabold text-slate-900">Dashboard</h1>
        <p className="mt-2 text-slate-600">Live numbers from Supabase views, CTEs and subqueries.</p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      {loading ? (
        <div className="card h-64 animate-pulse bg-slate-100" />
      ) : (
        <>
          <SectionCard
            title="Summary"
            description="Totals from one view that combines three CTEs."
            sqlTags={["CREATE VIEW", "WITH (CTE)", "COALESCE"]}
          >
            <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
              {stats.map((s) => (
                <div key={s.label} className="flex items-center gap-4 rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                  <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-50 text-2xl">{s.icon}</div>
                  <div>
                    <p className="text-2xl font-extrabold text-slate-900">{s.value}</p>
                    <p className="text-sm text-slate-500">{s.label}</p>
                  </div>
                </div>
              ))}
            </div>
            {summary && (
              <div className="px-5 pb-5">
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand-500 to-fuchsia-500"
                    style={{ width: `${Math.min(100, summary.seat_fill_rate)}%` }}
                  />
                </div>
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="Events That Need Promotion"
            description="Upcoming events with no registrations yet."
            sqlTags={["CREATE VIEW", "NOT EXISTS", "CORRELATED SUBQUERY"]}
          >
            <DataTable
              rows={noRegs}
              empty="Every upcoming event has at least one registration."
              columns={[
                { key: "title", label: "Event", render: (r) => <span className="font-semibold text-slate-900">{r.title}</span> },
                { key: "society", label: "Society" },
                { key: "start_time", label: "Starts", render: (r) => formatDate(r.start_time) },
                { key: "max_seats", label: "Seats" },
              ]}
            />
          </SectionCard>

          <SectionCard
            title="Category Tree"
            description="All categories with their full path, built level by level."
            sqlTags={["CREATE VIEW", "WITH RECURSIVE"]}
          >
            <ul className="divide-y divide-slate-100">
              {tree.map((c) => (
                <li key={c.category_id} className="flex items-center justify-between px-5 py-2.5 text-sm">
                  <span className="flex items-center gap-2" style={{ paddingLeft: `${c.depth * 24}px` }}>
                    <span className="text-slate-300">{c.depth === 0 ? "■" : "└"}</span>
                    <span className={c.depth === 0 ? "font-bold text-slate-900" : "text-slate-700"}>{c.name}</span>
                    <span className="hidden sm:inline text-xs text-slate-400">{c.path}</span>
                  </span>
                  <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                    {c.event_count} {c.event_count === 1 ? "event" : "events"}
                  </span>
                </li>
              ))}
            </ul>
          </SectionCard>
        </>
      )}
    </div>
  );
}
