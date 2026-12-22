"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

// Returns the logged-in auth user and their row from public.users (role etc.)
export function useUser() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadProfile(authUser) {
      setUser(authUser);
      if (!authUser) {
        setProfile(null);
        setLoading(false);
        return;
      }
      const { data } = await supabase
        .from("users")
        .select("user_id, full_name, email, roll_no, role")
        .eq("user_id", authUser.id)
        .single();
      setProfile(data);
      setLoading(false);
    }

    supabase.auth.getUser().then(({ data }) => loadProfile(data.user));

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      loadProfile(session?.user ?? null);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  return { user, profile, loading };
}
