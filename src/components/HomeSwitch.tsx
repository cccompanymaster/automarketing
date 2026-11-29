"use client";

// "/" is the guest landing (also what crawlers get). Members have no separate
// home: once a session is restored they are sent to 마이페이지 (admins to
// /admin). The <head> script in layout.tsx sets html.is-member before paint
// when a session is stored, hiding the landing so members don't see it flash.

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { isAdminUser } from "@/lib/admin";

export function HomeSwitch({ children }: { children: ReactNode }) {
  const { hydrated, isAuthenticated, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.classList.toggle("is-member", isAuthenticated);
    if (isAuthenticated) router.replace(isAdminUser(user) ? "/admin" : "/mypage");
  }, [hydrated, isAuthenticated, user, router]);

  if (hydrated && isAuthenticated) return <main className="flex-1 bg-slate-50" aria-busy="true" />;
  return (
    <div data-guest-only className="flex flex-1 flex-col">
      {children}
    </div>
  );
}
