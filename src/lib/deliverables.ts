import { getSupabase } from "@/lib/supabase";

export interface Deliverable {
  id: string;
  userEmail: string;
  title: string;
  content: string;
  createdAt: string; // ISO
}

// --- Stub storage (localStorage, keyed by member email) ---------------------

const STUB_PREFIX = "selfmarketing.deliverables.";

const stubKey = (email: string) => `${STUB_PREFIX}${email.trim().toLowerCase()}`;

export function loadStubDeliverables(email: string): Deliverable[] {
  try {
    const raw = localStorage.getItem(stubKey(email));
    if (raw) return JSON.parse(raw) as Deliverable[];
  } catch {
    /* ignore */
  }
  return [];
}

export function saveStubDeliverables(email: string, rows: Deliverable[]) {
  try {
    localStorage.setItem(stubKey(email), JSON.stringify(rows));
  } catch {
    /* ignore */
  }
}

function newId(): string {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

// --- Admin operations (upload + list) ---------------------------------------

export interface UploadDeliverableInput {
  userEmail: string;
  title: string;
  content: string;
}

/** Admin: upload a deliverable for a member. */
export async function adminUploadDeliverable(input: UploadDeliverableInput): Promise<void> {
  const supabase = getSupabase();
  if (supabase) {
    const { error } = await supabase.rpc("admin_upload_deliverable", {
      p_email: input.userEmail.trim().toLowerCase(),
      p_title: input.title,
      p_content: input.content,
    });
    if (error) throw new Error(error.message);
    return;
  }
  // Stub: push into the member's local list.
  const row: Deliverable = {
    id: newId(),
    userEmail: input.userEmail.trim().toLowerCase(),
    title: input.title,
    content: input.content,
    createdAt: new Date().toISOString(),
  };
  const rows = [row, ...loadStubDeliverables(row.userEmail)].slice(0, 100);
  saveStubDeliverables(row.userEmail, rows);
}

/** Admin: list every deliverable (RLS lets is_admin() read all rows). */
export async function adminListDeliverables(): Promise<Deliverable[]> {
  const supabase = getSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from("deliverables")
      .select("id,user_email,title,content,created_at")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapRow);
  }
  // Stub: scan all local member lists.
  const all: Deliverable[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(STUB_PREFIX)) {
        all.push(...(JSON.parse(localStorage.getItem(key) ?? "[]") as Deliverable[]));
      }
    }
  } catch {
    /* ignore */
  }
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapRow(r: Record<string, any>): Deliverable {
  return {
    id: r.id as string,
    userEmail: (r.user_email as string) ?? "",
    title: (r.title as string) ?? "",
    content: (r.content as string) ?? "",
    createdAt: r.created_at as string,
  };
}
