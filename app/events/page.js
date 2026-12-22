"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { useUser } from "@/lib/useUser";

// Current local time as "YYYY-MM-DDTHH:mm:ss" (events are stored in local time)
function localNow() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

function formatTime(value) {
  return new Date(value).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit" });
}

const categoryColors = {
  Seminar: "bg-sky-100 text-sky-700",
  Workshop: "bg-amber-100 text-amber-700",
  Sports: "bg-emerald-100 text-emerald-700",
  Cultural: "bg-pink-100 text-pink-700",
  Competition: "bg-violet-100 text-violet-700",
};

export default function EventsPage() {
  const { user, loading: userLoading } = useUser();
  const [events, setEvents] = useState([]);
  const [myEventIds, setMyEventIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);

    // Upcoming events with seats left (from the event_details view)
    const { data: eventRows, error } = await supabase
      .from("event_details")
      .select("*")
      .eq("status", "upcoming")
      .gte("start_time", localNow())
      .order("start_time", { ascending: true });

    if (error) setMessage(error.message);
    setEvents(eventRows || []);

    // Events the logged-in student is registered for
    if (user) {
      const { data: regRows } = await supabase
        .from("registrations")
        .select("event_id")
        .eq("user_id", user.id)
        .eq("status", "registered");
      setMyEventIds((regRows || []).map((r) => r.event_id));
    } else {
      setMyEventIds([]);
    }

    setLoading(false);
  }, [user]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!userLoading) loadData();
  }, [userLoading, loadData]);

  async function handleRegister(eventId) {
    setBusyId(eventId);
    const { data, error } = await supabase.rpc("register_for_event", { p_event_id: eventId });
    setMessage(error ? error.message : data);
    setBusyId(null);
    loadData();
  }

  async function handleCancel(eventId) {
    setBusyId(eventId);
    const { data, error } = await supabase.rpc("cancel_registration", { p_event_id: eventId });
    setMessage(error ? error.message : data);
    setBusyId(null);
    loadData();
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">Discover</p>
          <h1 className="mt-1 text-3xl sm:text-4xl font-extrabold text-slate-900">Upcoming Events</h1>
          <p className="mt-2 text-slate-600">Register before the seats run out.</p>
        </div>
        {!loading && (
          <span className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm border border-slate-200">
            {events.length} {events.length === 1 ? "event" : "events"}
          </span>
        )}
      </div>

      {message && <div className="alert mt-6">{message}</div>}

      {loading ? (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="card h-72 animate-pulse bg-slate-100" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="card mt-8 p-12 text-center">
          <div className="text-5xl">🗓️</div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">No upcoming events yet</h2>
          <p className="mt-1 text-sm text-slate-500">Check back soon. New events are posted by societies every week.</p>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => {
            const isRegistered = myEventIds.includes(event.event_id);
            const isFull = event.seats_left <= 0;
            const start = new Date(event.start_time);
            const filled = Math.min(100, Math.round((event.registered_count / event.max_seats) * 100));

            return (
              <div
                key={event.event_id}
                className="card group flex flex-col overflow-hidden transition hover:-translate-y-1 hover:shadow-lg"
              >
                <div className="h-2 bg-gradient-to-r from-brand-500 to-fuchsia-500" />

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start gap-4">
                    <div className="shrink-0 rounded-xl bg-brand-50 px-3 py-2 text-center">
                      <p className="text-xs font-bold uppercase text-brand-600">
                        {start.toLocaleDateString("en-PK", { month: "short" })}
                      </p>
                      <p className="text-2xl font-extrabold leading-none text-slate-900">{start.getDate()}</p>
                    </div>
                    <div className="min-w-0">
                      {event.category_name && (
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            categoryColors[event.category_name] || "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {event.category_name}
                        </span>
                      )}
                      <h2 className="mt-1 text-lg font-bold leading-snug text-slate-900">{event.title}</h2>
                      <p className="text-sm text-slate-500">{event.society_name}</p>
                    </div>
                  </div>

                  {event.description && (
                    <p className="mt-4 line-clamp-3 text-sm text-slate-600">{event.description}</p>
                  )}

                  <div className="mt-4 space-y-1.5 text-sm text-slate-600">
                    <p>📍 {event.venue}</p>
                    <p>🕒 {formatTime(event.start_time)} – {formatTime(event.end_time)}</p>
                  </div>

                  <div className="mt-5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className={isFull ? "text-rose-600" : "text-emerald-600"}>
                        {isFull ? "Seats full" : `${event.seats_left} seats left`}
                      </span>
                      <span className="text-slate-400">{event.registered_count}/{event.max_seats}</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${isFull ? "bg-rose-500" : "bg-gradient-to-r from-emerald-400 to-emerald-600"}`}
                        style={{ width: `${filled}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-auto pt-5">
                    {!user ? (
                      <Link href="/login" className="btn-outline w-full">
                        Login to register →
                      </Link>
                    ) : isRegistered ? (
                      <div className="space-y-2">
                        <p className="text-center text-xs font-semibold text-emerald-600">✓ You are registered</p>
                        <button
                          onClick={() => handleCancel(event.event_id)}
                          disabled={busyId === event.event_id}
                          className="btn-danger w-full disabled:opacity-60"
                        >
                          Cancel Registration
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => handleRegister(event.event_id)}
                        disabled={isFull || busyId === event.event_id}
                        className="btn-primary w-full"
                      >
                        {isFull ? "Event Full" : busyId === event.event_id ? "Registering..." : "Register Now"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
