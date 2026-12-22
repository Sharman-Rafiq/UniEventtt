"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { useUser } from "@/lib/useUser";

function NavLink({ href, children }) {
  const pathname = usePathname();
  const active = pathname === href;
  return (
    <Link
      href={href}
      className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
        active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:text-brand-700"
      }`}
    >
      {children}
    </Link>
  );
}

export default function Navbar() {
  const router = useRouter();
  const { user, profile } = useUser();

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  const initials = (profile?.full_name || "U")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/80 backdrop-blur">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-fuchsia-600 text-white font-bold">
            U
          </span>
          <span className="text-lg font-bold tracking-tight text-slate-900">
            Uni<span className="text-brand-600">Event</span>
          </span>
        </Link>

        <nav className="flex items-center gap-1">
          <NavLink href="/events">Events</NavLink>
          <NavLink href="/reports">Reports</NavLink>
          <NavLink href="/analytics">Analytics</NavLink>
          {(profile?.role === "organizer" || profile?.role === "admin") && (
            <NavLink href="/organizer">Dashboard</NavLink>
          )}
          {profile?.role === "admin" && <NavLink href="/admin">Admin</NavLink>}

          {user ? (
            <div className="ml-2 flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                  {initials}
                </span>
                <div className="leading-tight">
                  <p className="text-sm font-semibold text-slate-800">{profile?.full_name}</p>
                  <p className="text-xs capitalize text-slate-500">{profile?.role}</p>
                </div>
              </div>
              <button onClick={handleLogout} className="btn-outline !py-1.5">
                Logout
              </button>
            </div>
          ) : (
            <div className="ml-2 flex items-center gap-2">
              <NavLink href="/login">Login</NavLink>
              <Link href="/signup" className="btn-primary !py-2">
                Sign up
              </Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
