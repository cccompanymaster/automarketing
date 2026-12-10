"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "@/components/AuthProvider";
import {
  loadStubDeliverables,
  mapRow,
  type Deliverable,
} from "@/lib/deliverables";

interface DeliverablesContextValue {
  deliverables: Deliverable[];
  loading: boolean;
  refresh: () => Promise<void>;
}

const DeliverablesContext = createContext<DeliverablesContextValue | null>(null);

export function DeliverablesProvider({ children }: { children: ReactNode }) {
  const supabase = getSupabase();
  const { user } = useAuth();
  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!user?.email) {
      setDeliverables([]);
      return;
    }
    if (supabase) {
      setLoading(true);
      try {
        const { data } = await supabase
          .from("deliverables")
          .select("id,user_email,title,content,created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false });
        setDeliverables((data ?? []).map(mapRow));
      } finally {
        setLoading(false);
      }
      return;
    }
    setDeliverables(loadStubDeliverables(user.email));
  }, [supabase, user]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs to current user
    void refresh();
  }, [refresh]);

  const value = useMemo<DeliverablesContextValue>(
    () => ({
      deliverables,
      loading,
      refresh,
    }),
    [deliverables, loading, refresh],
  );

  return <DeliverablesContext.Provider value={value}>{children}</DeliverablesContext.Provider>;
}

export function useDeliverables(): DeliverablesContextValue {
  const ctx = useContext(DeliverablesContext);
  if (!ctx) throw new Error("useDeliverables must be used within a DeliverablesProvider");
  return ctx;
}
