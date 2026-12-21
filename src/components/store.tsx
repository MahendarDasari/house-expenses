"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { loadProjectData, type ProjectData } from "@/lib/data";
import type { Project, Role } from "@/lib/types";

interface Store extends ProjectData {
  user: User;
  role: Role;
  isOwner: boolean;
  canWrite: boolean;
  reload: () => Promise<void>;
  nameOf: (userId: string | null | undefined) => string;
  toast: (msg: string) => void;
  /** Every house this person belongs to (for the switcher). */
  projects: { project: Project; role: Role }[];
  switchProject: (id: string) => void;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside provider");
  return s;
}

export function StoreProvider({
  user,
  role,
  initial,
  toast,
  projects,
  switchProject,
  children,
}: {
  projects: { project: Project; role: Role }[];
  switchProject: (id: string) => void;
  user: User;
  role: Role;
  initial: ProjectData;
  toast: (msg: string) => void;
  children: ReactNode;
}) {
  const [data, setData] = useState<ProjectData>(initial);
  const reload = useCallback(async () => {
    setData(await loadProjectData(initial.project.id));
  }, [initial.project.id]);

  const value = useMemo<Store>(() => {
    const names = new Map(data.profiles.map((p) => [p.id, p.display_name || p.email?.split("@")[0] || "Someone"]));
    return {
      ...data,
      user,
      role,
      isOwner: role === "owner",
      canWrite: role === "owner" || role === "member",
      reload,
      toast,
      projects,
      switchProject,
      nameOf: (id) => (id ? (id === user.id ? "You" : (names.get(id) ?? "Someone")) : ""),
    };
  }, [data, user, role, reload, toast, projects, switchProject]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
