"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import AuthCard from "@/components/AuthCard";

// One login page for all three portals. Everyone signs in the same way;
// the role stored in public.users decides which portal they may open.
const portals = {
  student: {
    label: "Student",
    title: "Student Login",
    subtitle: "Log in to register for events.",
    allowed: ["student", "organizer", "admin"],
    goTo: "/events",
  },
  organizer: {
    label: "Organizer",
    title: "Organizer Login",
    subtitle: "Log in to create events and see registrations.",
    allowed: ["organizer", "admin"],
    goTo: "/organizer",
  },
  admin: {
    label: "Admin",
    title: "Admin Portal Login",
    subtitle: "Log in to manage users, societies and events.",
    allowed: ["admin"],
    goTo: "/admin",
  },
};

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initial = portals[searchParams.get("as")] ? searchParams.get("as") : "student";

  const [portal, setPortal] = useState(initial);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const current = portals[portal];

  async function handleLogin(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setLoading(false);
      setMessage(error.message);
      return;
    }

    // Check the user's role before opening the chosen portal
    const { data: profile } = await supabase
      .from("users")
      .select("role")
      .eq("user_id", data.user.id)
      .single();

    setLoading(false);

    if (!profile || !current.allowed.includes(profile.role)) {
      await supabase.auth.signOut();
      setMessage(`This account is not an ${current.label.toLowerCase()}. Choose the right portal above.`);
      return;
    }

    router.push(current.goTo);
  }

  return (
    <AuthCard title={current.title} subtitle={current.subtitle}>
      <div className="mb-6 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
        {Object.entries(portals).map(([key, p]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setPortal(key);
              setMessage("");
            }}
            className={`rounded-lg py-2 text-sm font-semibold transition ${
              portal === key ? "bg-white text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleLogin} className="space-y-5">
        <div>
          <label className="label">University email</label>
          <input type="email" placeholder="f2023266001@umt.edu.pk" required value={email}
            onChange={(e) => setEmail(e.target.value)} className="input" />
        </div>
        <div>
          <label className="label">Password</label>
          <input type="password" placeholder="••••••••" required value={password}
            onChange={(e) => setPassword(e.target.value)} className="input" />
        </div>

        <button type="submit" disabled={loading} className="btn-primary w-full !py-3">
          {loading ? "Logging in..." : `Login as ${current.label}`}
        </button>
      </form>

      {message && (
        <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {message}
        </p>
      )}

      <p className="mt-8 text-sm text-center text-slate-600">
        New {current.label.toLowerCase()}?{" "}
        <Link href={`/signup?as=${portal}`} className="font-semibold text-brand-600 hover:underline">
          Create {portal === "admin" ? "an" : "a"} {current.label.toLowerCase()} account
        </Link>
      </p>
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="card mx-auto h-96 max-w-4xl animate-pulse bg-slate-100" />}>
      <LoginForm />
    </Suspense>
  );
}
