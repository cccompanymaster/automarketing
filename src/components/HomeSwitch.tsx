"use client";

// "/" is the guest landing (also what crawlers get). Members have no separate
// home: once a session is restored they are sent to 마이페이지 (admins to
// /admin). The <head> script in layout.tsx sets html.is-member before paint
// when a session is stored, hiding the landing so members don't see it flash.

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { useIsAdmin } from "@/components/useIsAdmin";

export function HomeSwitch({ children }: { children: ReactNode }) {
  const { hydrated, isAuthenticated } = useAuth();
  const { isAdmin, checked } = useIsAdmin();
  const router = useRouter();

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.classList.toggle("is-member", isAuthenticated);
    if (!isAuthenticated) return;
    if (!checked) return; // wait for the admin check before choosing a page
    // Old links into landing sections keep working for members: "/#services"
    // (전체 서비스) → the store, "/#faq" → the FAQ page; plain "/" → their page.
    const hash = window.location.hash;
    const target =
      hash === "#services" ? "/pricing/" : hash === "#faq" ? "/faq/" : isAdmin ? "/admin" : "/mypage";
    router.replace(target);
  }, [hydrated, isAuthenticated, isAdmin, checked, router]);

  if (hydrated && isAuthenticated) return <main className="flex-1 bg-slate-50" aria-busy="true" />;
  return (
    <div data-guest-only className="flex flex-1 flex-col">
      {children}
    </div>
  );
}
