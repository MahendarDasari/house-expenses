"use client";
import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { isConfigured, supabase } from "@/lib/supabase";
import { loadMyProjects, loadProjectData, type ProjectData } from "@/lib/data";
import type { Project, Role } from "@/lib/types";
import { StoreProvider } from "./store";
import { Shell } from "./Shell";
import { SignIn } from "./screens/SignIn";
import { Onboard } from "./screens/Onboard";
import { ResetPassword } from "./screens/ResetPassword";
import { Button, Spinner } from "./ui";
import { useI18n } from "@/lib/i18n";

type State =
  | { kind: "loading" }
  | { kind: "signedOut" }
  | { kind: "noProject"; session: Session }
  | { kind: "ready"; session: Session; role: Role; data: ProjectData; projects: { project: Project; role: Role }[] }
  | { kind: "resetPassword"; session: Session | null }
  | { kind: "error"; message: string };

export function AppRoot() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const { t } = useI18n();

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((m) => (m === msg ? null : m)), 2600);
  }, []);

  const loadFor = useCallback(async (session: Session | null) => {
    if (!session) {
      setState({ kind: "signedOut" });
      return;
    }
    try {
      const projects = await loadMyProjects();
      if (projects.length === 0) {
        setState({ kind: "noProject", session });
        return;
      }
      const saved = localStorage.getItem("projectId");
      const pick = projects.find((p) => p.project.id === saved) ?? projects[0];
      const data = await loadProjectData(pick.project.id);
      localStorage.setItem("projectId", pick.project.id);
      setState({ kind: "ready", session, role: pick.role, data, projects });
    } catch (e) {
      setState({ kind: "error", message: (e as Error).message });
    }
  }, []);

  useEffect(() => {
    if (!isConfigured) return;
    const db = supabase();
    let current: string | undefined;
    db.auth.getSession().then(({ data }) => {
      current = data.session?.user.id;
      void loadFor(data.session);
    });
    const { data: sub } = db.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        current = session?.user.id;
        setState({ kind: "resetPassword", session });
        return;
      }
      // Only reload on a real change of user, not on token refreshes.
      if (session?.user.id !== current) {
        current = session?.user.id;
        void loadFor(session);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [loadFor]);

  if (!isConfigured) {
    return (
      <main className="mx-auto max-w-md p-6">
        <h1 className="text-xl font-bold">Almost there</h1>
        <p className="mt-2 text-ink-soft">
          The app is not connected to its database yet. Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> (see README).
        </p>
      </main>
    );
  }

  let body;
  switch (state.kind) {
    case "loading":
      body = <Spinner label={t("Loading…")} />;
      break;
    case "resetPassword":
      body = <ResetPassword onDone={() => loadFor(state.session)} />;
      break;
    case "signedOut":
      body = <SignIn />;
      break;
    case "noProject":
      body = <Onboard email={state.session.user.email ?? ""} onCreated={() => loadFor(state.session)} />;
      break;
    case "error":
      body = (
        <main className="mx-auto max-w-md p-6 text-center">
          <p className="font-semibold">{t("Something went wrong")}</p>
          <p className="mt-1 text-sm text-ink-soft">{state.message}</p>
          <Button className="mt-4" onClick={() => location.reload()}>
            {t("Try again")}
          </Button>
        </main>
      );
      break;
    case "ready":
      body = (
        <StoreProvider
          key={state.data.project.id}
          user={state.session.user}
          role={state.role}
          initial={state.data}
          projects={state.projects}
          switchProject={(id) => {
            localStorage.setItem("projectId", id);
            window.location.hash = "/";
            void loadFor(state.session);
          }}
          toast={toast}
        >
          <Shell />
        </StoreProvider>
      );
  }

  return (
    <>
      {body}
      {toastMsg && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4">
          <div role="status" className="rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-page shadow-lg">
            {toastMsg}
          </div>
        </div>
      )}
    </>
  );
}
