"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import DataTable from "@/components/DataTable";
import SectionCard from "@/components/SectionCard";

// All grouping, joining and NULL handling happens in the SQL views
// (database/04_queries_views.sql). This page only displays the rows.
const analytics = supabase.schema("analytics");

const matchStyle = {
  Matched: "bg-emerald-100 text-emerald-700",
  "Category without events": "bg-amber-100 text-amber-700",
  "Event without category": "bg-rose-100 text-rose-700",
};

export default function ReportsPage() {
  const [societies, setSocieties] = useState([]);
  const [hierarchy, setHierarchy] = useState([]);
  const [coverage, setCoverage] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      const [soc, hier, cov] = await Promise.all([
        analytics.from("v_society_activity").select("*"),
        analytics.from("v_category_hierarchy").select("*"),
        analytics.from("v_category_coverage").select("*"),
      ]);

      const firstError = soc.error || hier.error || cov.error;
      if (firstError) setError(firstError.message);

      setSocieties(soc.data || []);
      setHierarchy(hier.data || []);
      setCoverage(cov.data || []);
      setLoading(false);
    }
    load();
  }, []);

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">Reports</p>
        <h1 className="mt-1 text-3xl sm:text-4xl font-extrabold text-slate-900">Event Reports</h1>
        <p className="mt-2 text-slate-600">Live listings built from SQL views in Supabase.</p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      {loading ? (
        <div className="card h-64 animate-pulse bg-slate-100" />
      ) : (
        <>
          <SectionCard
            title="Society Activity"
            description="Societies that have held at least one event, with their registrations."
            sqlTags={["INNER JOIN", "LEFT JOIN", "GROUP BY", "HAVING", "COALESCE"]}
          >
            <DataTable
              rows={societies}
              columns={[
                { key: "society", label: "Society", render: (r) => <span className="font-semibold text-slate-900">{r.society}</span> },
                { key: "organizer", label: "Organizer" },
                { key: "total_events", label: "Events" },
                { key: "upcoming_events", label: "Upcoming" },
                { key: "total_registrations", label: "Registrations" },
                { key: "avg_registrations_per_event", label: "Avg / event" },
              ]}
            />
          </SectionCard>

          <SectionCard
            title="Category Hierarchy"
            description="Each category next to its parent category."
            sqlTags={["SELF JOIN", "LEFT JOIN", "COALESCE", "SUBQUERY"]}
          >
            <DataTable
              rows={hierarchy}
              columns={[
                { key: "category", label: "Category", render: (r) => <span className="font-semibold text-slate-900">{r.category}</span> },
                {
                  key: "parent_category",
                  label: "Parent category",
                  render: (r) => (
                    <span className={r.parent_category === "Top level" ? "text-slate-400" : ""}>{r.parent_category}</span>
                  ),
                },
                { key: "event_count", label: "Events" },
              ]}
            />
          </SectionCard>

          <SectionCard
            title="Category Coverage"
            description="Categories with no events and events with no category, in one list."
            sqlTags={["FULL OUTER JOIN", "COALESCE", "CASE"]}
          >
            <DataTable
              rows={coverage}
              columns={[
                { key: "category", label: "Category", render: (r) => <span className="font-semibold text-slate-900">{r.category}</span> },
                { key: "event_title", label: "Event" },
                {
                  key: "match_status",
                  label: "Status",
                  render: (r) => (
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${matchStyle[r.match_status]}`}>
                      {r.match_status}
                    </span>
                  ),
                },
              ]}
            />
          </SectionCard>
        </>
      )}
    </div>
  );
}
