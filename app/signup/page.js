"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import AuthCard from "@/components/AuthCard";

// The chosen role goes into the signup metadata. The database trigger
// handle_new_user() (database/05_logic.sql) decides the final role:
// admin only with the correct admin access code.
const roles = {
  student: {
    label: "Student",
    title: "Create Student Account",
    subtitle: "Register for UMT events with your university email.",
    idLabel: "Roll number",
    idPlaceholder: "F2023266001",
    goTo: "/events",
  },
  organizer: {
    label: "Organizer",
    title: "Create Organizer Account",
    subtitle: "Post events for your society and track registrations.",
    idLabel: "Roll / employee number",
    idPlaceholder: "Optional",
    goTo: "/organizer",
  },
  admin: {
    label: "Admin",
    title: "Create Admin Account",
    subtitle: "Manage users, societies and every event.",
    idLabel: "Employee number",
    idPlaceholder: "Optional",
    goTo: "/admin",
  },
};

const goToForRole = { student: "/events", organizer: "/organizer", admin: "/admin" };

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initial = roles[searchParams.get("as")] ? searchParams.get("as") : "student";

  const [role, setRole] = useState(initial);
  const [form, setForm] = useState({ full_name: "", roll_no: "", email: "", password: "", admin_code: "" });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const current = roles[role];

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSignup(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const metadata = { full_name: form.full_name, roll_no: form.roll_no, role };
    if (role === "admin") metadata.admin_code = form.admin_code;

    const { data, error } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: { data: metadata },
    });

    if (error) {
      setLoading(false);
      setMessage(error.message);
      return;
    }

    if (!data.session) {
      setLoading(false);
      setMessage("Account created. Please check your email to confirm, then log in.");
      return;
    }

    // Read the role the database actually gave this account
    const { data: profile } = await supabase
      .from("users")
      .select("role")
      .eq("user_id", data.user.id)
      .single();

    setLoading(false);

    if (role === "admin" && profile?.role !== "admin") {
      setMessage("Wrong admin access code. Your account was created as a student.");
      return;
    }

    router.push(goToForRole[profile?.role] || current.goTo);
  }

  return (
    <AuthCard title={current.title} subtitle={current.subtitle}>
      <div className="mb-6 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
        {Object.entries(roles).map(([key, r]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setRole(key);
              setMessage("");
            }}
            className={`rounded-lg py-2 text-sm font-semibold transition ${
              role === key ? "bg-white text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSignup} className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="label">Full name</label>
            <input name="full_name" placeholder="Your full name" required value={form.full_name}
              onChange={handleChange} className="input" />
          </div>
          <div>
            <label className="label">{current.idLabel}</label>
            <input name="roll_no" placeholder={current.idPlaceholder} value={form.roll_no}
              onChange={handleChange} className="input" />
          </div>
        </div>
        <div>
          <label className="label">University email</label>
          <input name="email" type="email" placeholder="name@umt.edu.pk" required value={form.email}
            onChange={handleChange} className="input" />
        </div>
        <div>
          <label className="label">Password</label>
          <input name="password" type="password" placeholder="At least 6 characters" required
            minLength={6} value={form.password} onChange={handleChange} className="input" />
        </div>

        {role === "admin" && (
          <div>
            <label className="label">Admin access code</label>
            <input name="admin_code" type="password" placeholder="Given by the university" required
              value={form.admin_code} onChange={handleChange} className="input" />
          </div>
        )}

        <button type="submit" disabled={loading} className="btn-primary w-full !py-3">
          {loading ? "Creating account..." : `Sign up as ${current.label}`}
        </button>
      </form>

      {message && <p className="alert mt-5">{message}</p>}

      <p className="mt-8 text-sm text-center text-slate-600">
        Already have an account?{" "}
        <Link href={`/login?as=${role}`} className="font-semibold text-brand-600 hover:underline">
          Login as {current.label}
        </Link>
      </p>
    </AuthCard>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="card mx-auto h-96 max-w-4xl animate-pulse bg-slate-100" />}>
      <SignupForm />
    </Suspense>
  );
}
