"use client";

// Is the signed-in member an admin? The build-time allowlist answers at once;
// otherwise (an admin granted from the admin screen) the database is asked
// once per session and the answer cached in sessionStorage. `checked` stays
// false until the answer is known, so redirects must wait for it.

import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { isAdminUser } from "@/lib/admin";
import { amIAdmin } from "@/lib/adminRoles";
import { isSupabaseConfigured } from "@/lib/supabase";

const KEY = "selfmarketing.isAdmin.";
const memory = new Map<string, boolean>();

function cached(uid: string): boolean | undefined {
  if (memory.has(uid)) return memory.get(uid);
  try {
    const v = sessionStorage.getItem(KEY + uid);
    if (v === "1" || v === "0") return v === "1";
  } catch {
    /* storage blocked */
  }
  return undefined;
}

export function useIsAdmin(): { isAdmin: boolean; checked: boolean } {
  const { user, hydrated } = useAuth();
  const allow = isAdminUser(user);
  const [, setTick] = useState(0);
  const needsDb = hydrated && !!user && !allow && isSupabaseConfigured;
  const known = needsDb && user ? cached(user.id) : undefined;

  useEffect(() => {
    if (!needsDb || !user || known !== undefined) return;
    let alive = true;
    void amIAdmin().then((ok) => {
      memory.set(user.id, ok);
      try {
        sessionStorage.setItem(KEY + user.id, ok ? "1" : "0");
      } catch {
        /* storage blocked */
      }
      if (alive) setTick((t) => t + 1);
    });
    return () => {
      alive = false;
    };
  }, [needsDb, user, known]);

  if (!hydrated) return { isAdmin: false, checked: false };
  if (!user) return { isAdmin: false, checked: true };
  if (allow) return { isAdmin: true, checked: true };
  if (!isSupabaseConfigured) return { isAdmin: false, checked: true };
  return known === undefined ? { isAdmin: false, checked: false } : { isAdmin: known, checked: true };
}

/** Forget the cached answer (after the role changes for this member). */
export function forgetAdminCheck(uid: string) {
  memory.delete(uid);
  try {
    sessionStorage.removeItem(KEY + uid);
  } catch {
    /* storage blocked */
  }
}
