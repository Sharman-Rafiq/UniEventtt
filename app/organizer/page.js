"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { useUser } from "@/lib/useUser";

const emptyForm = {
  title: "",
  description: "",
  society_id: "",
  category_id: "",
  venue: "",
  start_time: "",
  end_time: "",
  max_seats: "",
};

function formatDate(value) {
  return new Date(value).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" });
}

export default function OrganizerPage() {
  const { user, profile, loading: userLoading } = useUser();
  const [societies, setSocieties] = useState([]);
  const [categories, setCategories] = useState([]);
  const [myEvents, setMyEvents] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [openEventId, setOpenEventId] = useState(null);
  const [students, setStudents] = useState([]);

  const isOrganizer = profile?.role === "organizer" || profile?.role === "admin";

  const loadMyEvents = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from("events")
      .select("event_id, title, venue, start_time, max_seats, status, societies(name)")
      .eq("created_by", user.id)
      .order("start_time", { ascending: false });
    setMyEvents(data || []);
  }, [user]);

  useEffect(() => {
    if (!isOrganizer) return;
    supabase.from("societies").select("society_id, name").order("name")
      .then(({ data }) => setSocieties(data || []));
    supabase.from("categories").select("category_id, name").order("name")
      .then(({ data }) => setCategories(data || []));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadMyEvents();
  }, [isOrganizer, loadMyEvents]);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleCreate(e) {
    e.preventDefault();
    setMessage("");

    if (form.end_time <= form.start_time) {
      setMessage("End time must be after start time.");
      return;
    }

    setSaving(true);
    const { error } = await supabase.from("events").insert({
      title: form.title,
      description: form.description,
      society_id: Number(form.society_id),
      category_id: form.category_id ? Number(form.category_id) : null,
      venue: form.venue,
      start_time: form.start_time,
      end_time: form.end_time,
      max_seats: Number(form.max_seats),
      created_by: user.id,
    });
    setSaving(false);

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Event created successfully.");
      setForm(emptyForm);
      loadMyEvents();
    }
  }

  async function handleCancelEvent(eventId) {
    if (!window.confirm("Cancel this event? Students will no longer be able to register.")) return;
    const { error } = await supabase
      .from("events")
      .update({ status: "cancelled" })
      .eq("event_id", eventId);
    setMessage(error ? error.message : "Event cancelled.");
    loadMyEvents();
  }

  async function toggleStudents(eventId) {
    if (openEventId === eventId) {
      setOpenEventId(null);
      return;
    }
    const { data, error } = await supabase.rpc("get_event_registrations", { p_event_id: eventId });
    if (error) setMessage(error.message);
    setStudents(data || []);
    setOpenEventId(eventId);
  }

  if (userLoading) return <div className="card h-64 animate-pulse bg-slate-100" />;

  if (!user) {
    return (
      <div className="card mx-auto max-w-md p-10 text-center">
        <div className="text-5xl">🔒</div>
        <h1 className="mt-4 text-xl font-bold text-slate-900">Please log in</h1>
        <p className="mt-1 text-sm text-slate-500">You need an organizer account to open the dashboard.</p>
        <Link href="/login" className="btn-primary mt-6">Go to Login</Link>
      </div>
    );
  }

  if (!isOrganizer) {
    return (
      <div className="card mx-auto max-w-md p-10 text-center">
        <div className="text-5xl">⛔</div>
        <h1 className="mt-4 text-xl font-bold text-rose-600">Access denied</h1>
        <p className="mt-1 text-sm text-slate-500">Only organizers can open this dashboard.</p>
        <Link href="/events" className="btn-outline mt-6">Back to Events</Link>
      </div>
    );
  }

  const upcomingCount = myEvents.filter((e) => e.status === "upcoming").length;
  const totalSeats = myEvents.reduce((sum, e) => sum + e.max_seats, 0);

  const stats = [
    { label: "Total events", value: myEvents.length, icon: "📅" },
    { label: "Upcoming", value: upcomingCount, icon: "🚀" },
    { label: "Total seats offered", value: totalSeats, icon: "🎟️" },
  ];

  const statusStyle = {
    upcoming: "bg-emerald-100 text-emerald-700",
    cancelled: "bg-rose-100 text-rose-700",
    completed: "bg-slate-100 text-slate-700",
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">Organizer</p>
        <h1 className="mt-1 text-3xl sm:text-4xl font-extrabold text-slate-900">
          Welcome, {profile?.full_name?.split(" ")[0]} 👋
        </h1>
        <p className="mt-2 text-slate-600">Create events and track who is coming.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="card flex items-center gap-4 p-5">
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-50 text-2xl">{s.icon}</div>
            <div>
              <p className="text-2xl font-extrabold text-slate-900">{s.value}</p>
              <p className="text-sm text-slate-500">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {message && <div className="alert">{message}</div>}

      {/* ---------- Create event ---------- */}
      <section className="card p-6 sm:p-8">
        <h2 className="text-xl font-bold text-slate-900">Create New Event</h2>
        <p className="mt-1 text-sm text-slate-500">Fill in the details. Students can register as soon as you publish.</p>

        <form onSubmit={handleCreate} className="mt-6 grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label">Event title</label>
            <input name="title" placeholder="e.g. AI Bootcamp 2026" required value={form.title}
              onChange={handleChange} className="input" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Description</label>
            <textarea name="description" placeholder="What is this event about?" rows={3} value={form.description}
              onChange={handleChange} className="input" />
          </div>

          <div>
            <label className="label">Society</label>
            <select name="society_id" required value={form.society_id} onChange={handleChange} className="input">
              <option value="">Select society</option>
              {societies.map((s) => (
                <option key={s.society_id} value={s.society_id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Category</label>
            <select name="category_id" value={form.category_id} onChange={handleChange} className="input">
              <option value="">Select category</option>
              {categories.map((c) => (
                <option key={c.category_id} value={c.category_id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">Venue</label>
            <input name="venue" placeholder="e.g. Auditorium, SST Block" required value={form.venue}
              onChange={handleChange} className="input" />
          </div>
          <div>
            <label className="label">Max seats</label>
            <input name="max_seats" type="number" min="1" placeholder="e.g. 100" required
              value={form.max_seats} onChange={handleChange} className="input" />
          </div>

          <div>
            <label className="label">Start time</label>
            <input name="start_time" type="datetime-local" required value={form.start_time}
              onChange={handleChange} className="input" />
          </div>
          <div>
            <label className="label">End time</label>
            <input name="end_time" type="datetime-local" required value={form.end_time}
              onChange={handleChange} className="input" />
          </div>

          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" disabled={saving} className="btn-primary !px-8 !py-3">
              {saving ? "Publishing..." : "Publish Event"}
            </button>
          </div>
        </form>
      </section>

      {/* ---------- My events ---------- */}
      <section>
        <h2 className="text-xl font-bold text-slate-900">My Events</h2>
        {myEvents.length === 0 ? (
          <div className="card mt-4 p-10 text-center text-sm text-slate-500">
            You have not created any events yet. Use the form above to publish your first one.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {myEvents.map((event) => (
              <div key={event.event_id} className="card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-slate-900">{event.title}</p>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusStyle[event.status] || statusStyle.completed}`}>
                        {event.status}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                      {event.societies?.name} · 📍 {event.venue} · 🗓 {formatDate(event.start_time)} · 🎟️ {event.max_seats} seats
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => toggleStudents(event.event_id)} className="btn-outline">
                      {openEventId === event.event_id ? "Hide students" : "View students"}
                    </button>
                    {event.status === "upcoming" && (
                      <button onClick={() => handleCancelEvent(event.event_id)} className="btn-danger">
                        Cancel event
                      </button>
                    )}
                  </div>
                </div>

                {openEventId === event.event_id && (
                  <div className="border-t border-slate-100 bg-slate-50/60 p-5 overflow-x-auto">
                    {students.length === 0 ? (
                      <p className="text-sm text-slate-500">No registrations yet.</p>
                    ) : (
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs uppercase tracking-wider text-slate-500">
                            <th className="pb-3 pr-4">#</th>
                            <th className="pb-3 pr-4">Name</th>
                            <th className="pb-3 pr-4">Roll No</th>
                            <th className="pb-3 pr-4">Email</th>
                            <th className="pb-3 pr-4">Status</th>
                            <th className="pb-3">Registered at</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {students.map((s, i) => (
                            <tr key={s.email} className="text-slate-700">
                              <td className="py-2.5 pr-4">{i + 1}</td>
                              <td className="py-2.5 pr-4 font-medium text-slate-900">{s.full_name}</td>
                              <td className="py-2.5 pr-4">{s.roll_no || "-"}</td>
                              <td className="py-2.5 pr-4">{s.email}</td>
                              <td className="py-2.5 pr-4">
                                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${
                                  s.status === "registered" ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>
                                  {s.status}
                                </span>
                              </td>
                              <td className="py-2.5">{formatDate(s.registered_at)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
