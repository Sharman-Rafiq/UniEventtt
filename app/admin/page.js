"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { useUser } from "@/lib/useUser";
import DataTable from "@/components/DataTable";
import SectionCard from "@/components/SectionCard";

// Admin Portal: every read and change goes through admin_* functions in
// database/05_logic.sql, which check is_admin() on the server.

function formatDate(value) {
  return new Date(value).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" });
}

const roleStyle = {
  admin: "bg-fuchsia-100 text-fuchsia-700",
  organizer: "bg-brand-100 text-brand-700",
  student: "bg-slate-100 text-slate-700",
};

const statusStyle = {
  upcoming: "bg-emerald-100 text-emerald-700",
  cancelled: "bg-rose-100 text-rose-700",
  completed: "bg-slate-100 text-slate-700",
};

const actionLabel = {
  event_created: "Event created",
  event_cancelled: "Event cancelled",
  registered: "Student registered",
  registration_cancelled: "Registration cancelled",
  role_changed: "Role changed",
  society_created: "Society added",
};

export default function AdminPage() {
  const { user, profile, loading: userLoading } = useUser();
  const [users, setUsers] = useState([]);
  const [societies, setSocieties] = useState([]);
  const [events, setEvents] = useState([]);
  const [activity, setActivity] = useState([]);
  const [message, setMessage] = useState("");
  const [societyForm, setSocietyForm] = useState({ name: "", description: "", organizer_id: "" });

  const isAdmin = profile?.role === "admin";

  const loadAll = useCallback(async () => {
    const [u, s, e, a] = await Promise.all([
      supabase.rpc("admin_list_users"),
      supabase.rpc("admin_list_societies"),
      supabase.from("event_details").select("*").order("start_time", { ascending: true }),
      supabase.rpc("admin_recent_activity", { p_limit: 15 }),
    ]);
    const firstError = u.error || s.error || e.error || a.error;
    if (firstError) setMessage(firstError.message);
    setUsers(u.data || []);
    setSocieties(s.data || []);
    setEvents(e.data || []);
    setActivity(a.data || []);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (isAdmin) loadAll();
  }, [isAdmin, loadAll]);

  async function changeRole(userId, role) {
    const { data, error } = await supabase.rpc("admin_set_user_role", { p_user_id: userId, p_role: role });
    setMessage(error ? error.message : data);
    loadAll();
  }

  async function addSociety(e) {
    e.preventDefault();
    const { data, error } = await supabase.rpc("admin_create_society", {
      p_name: societyForm.name,
      p_description: societyForm.description,
      p_organizer_id: societyForm.organizer_id || null,
    });
    setMessage(error ? error.message : data);
    if (data === "Society added") setSocietyForm({ name: "", description: "", organizer_id: "" });
    loadAll();
  }

  async function cancelEvent(eventId) {
    if (!window.confirm("Cancel this event for everyone?")) return;
    const { data, error } = await supabase.rpc("admin_cancel_event", { p_event_id: eventId });
    setMessage(error ? error.message : data);
    loadAll();
  }

  if (userLoading) return <div className="card h-64 animate-pulse bg-slate-100" />;

  if (!user || !isAdmin) {
    return (
      <div className="card mx-auto max-w-md p-10 text-center">
        <div className="text-5xl">🛡️</div>
        <h1 className="mt-4 text-xl font-bold text-rose-600">Admins only</h1>
        <p className="mt-1 text-sm text-slate-500">
          {user ? "Your account does not have the admin role." : "Please log in with an admin account."}
        </p>
        <Link href={user ? "/events" : "/login?as=admin"} className="btn-primary mt-6">
          {user ? "Back to Events" : "Admin Login"}
        </Link>
      </div>
    );
  }

  const organizers = users.filter((u) => u.role === "organizer" || u.role === "admin");
  const counts = {
    students: users.filter((u) => u.role === "student").length,
    organizers: users.filter((u) => u.role === "organizer").length,
    upcoming: events.filter((e) => e.status === "upcoming").length,
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-fuchsia-600">Admin Portal</p>
        <h1 className="mt-1 text-3xl sm:text-4xl font-extrabold text-slate-900">Manage UniEvent</h1>
        <p className="mt-2 text-slate-600">Users, roles, societies and every event in one place.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        {[
          { label: "Users", value: users.length, icon: "👥" },
          { label: "Students", value: counts.students, icon: "🎓" },
          { label: "Organizers", value: counts.organizers, icon: "🧑‍💼" },
          { label: "Upcoming events", value: counts.upcoming, icon: "📅" },
        ].map((s) => (
          <div key={s.label} className="card flex items-center gap-4 p-5">
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-fuchsia-50 text-2xl">{s.icon}</div>
            <div>
              <p className="text-2xl font-extrabold text-slate-900">{s.value}</p>
              <p className="text-sm text-slate-500">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {message && <div className="alert">{message}</div>}

      {/* ---------- Users ---------- */}
      <SectionCard
        title="Users and Roles"
        description="Change a user's role. Organizers can create events; admins manage everything."
        sqlTags={["RETURNS TABLE", "LEFT JOIN", "supabase.rpc()"]}
      >
        <DataTable
          rows={users}
          columns={[
            {
              key: "full_name",
              label: "Name",
              render: (u) => (
                <div>
                  <p className="font-semibold text-slate-900">{u.full_name}</p>
                  <p className="text-xs text-slate-500">{u.email}</p>
                </div>
              ),
            },
            { key: "roll_no", label: "Roll No", render: (u) => u.roll_no || "-" },
            { key: "registrations", label: "Registrations" },
            {
              key: "role",
              label: "Role",
              render: (u) => (
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${roleStyle[u.role]}`}>
                  {u.role}
                </span>
              ),
            },
            {
              key: "change",
              label: "Change role",
              render: (u) =>
                u.user_id === user.id ? (
                  <span className="text-xs text-slate-400">You</span>
                ) : (
                  <select
                    value={u.role}
                    onChange={(e) => changeRole(u.user_id, e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm"
                  >
                    <option value="student">Student</option>
                    <option value="organizer">Organizer</option>
                    <option value="admin">Admin</option>
                  </select>
                ),
            },
          ]}
        />
      </SectionCard>

      {/* ---------- Societies ---------- */}
      <SectionCard
        title="Societies"
        description="Add a society and assign an organizer to it."
        sqlTags={["RETURNS TABLE", "COALESCE", "supabase.rpc()"]}
      >
        <form onSubmit={addSociety} className="grid gap-4 border-b border-slate-100 p-5 sm:grid-cols-4">
          <input
            placeholder="Society name"
            required
            value={societyForm.name}
            onChange={(e) => setSocietyForm({ ...societyForm, name: e.target.value })}
            className="input"
          />
          <input
            placeholder="Short description"
            value={societyForm.description}
            onChange={(e) => setSocietyForm({ ...societyForm, description: e.target.value })}
            className="input"
          />
          <select
            value={societyForm.organizer_id}
            onChange={(e) => setSocietyForm({ ...societyForm, organizer_id: e.target.value })}
            className="input"
          >
            <option value="">No organizer yet</option>
            {organizers.map((o) => (
              <option key={o.user_id} value={o.user_id}>{o.full_name}</option>
            ))}
          </select>
          <button type="submit" className="btn-primary">Add Society</button>
        </form>
        <DataTable
          rows={societies}
          columns={[
            { key: "name", label: "Society", render: (s) => <span className="font-semibold text-slate-900">{s.name}</span> },
            { key: "description", label: "Description", render: (s) => s.description || "-" },
            { key: "organizer", label: "Organizer" },
            { key: "event_count", label: "Events" },
          ]}
        />
      </SectionCard>

      {/* ---------- Events ---------- */}
      <SectionCard
        title="All Events"
        description="Every event from every society. Admins can cancel any upcoming event."
        sqlTags={["CREATE VIEW", "supabase.rpc()"]}
      >
        <DataTable
          rows={events}
          empty="No events yet."
          columns={[
            { key: "title", label: "Event", render: (e) => <span className="font-semibold text-slate-900">{e.title}</span> },
            { key: "society_name", label: "Society" },
            { key: "start_time", label: "Starts", render: (e) => formatDate(e.start_time) },
            { key: "seats", label: "Seats", render: (e) => `${e.registered_count}/${e.max_seats}` },
            {
              key: "status",
              label: "Status",
              render: (e) => (
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusStyle[e.status]}`}>
                  {e.status}
                </span>
              ),
            },
            {
              key: "action",
              label: "",
              render: (e) =>
                e.status === "upcoming" ? (
                  <button onClick={() => cancelEvent(e.event_id)} className="btn-danger !px-3 !py-1">
                    Cancel
                  </button>
                ) : null,
            },
          ]}
        />
      </SectionCard>

      {/* ---------- Activity ---------- */}
      <SectionCard
        title="Recent Activity"
        description="Latest entries from the internal audit.activity_log table."
        sqlTags={["audit schema", "RETURNS TABLE", "TRIGGER"]}
      >
        <DataTable
          rows={activity}
          empty="No activity yet."
          columns={[
            { key: "created_at", label: "When", render: (a) => formatDate(a.created_at) },
            { key: "action", label: "Action", render: (a) => actionLabel[a.action] || a.action },
            { key: "done_by", label: "By" },
            { key: "details", label: "Details" },
          ]}
        />
      </SectionCard>
    </div>
  );
}
