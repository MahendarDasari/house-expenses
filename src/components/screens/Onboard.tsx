"use client";
import { useState } from "react";
import { createProject } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { Button, Field, Input } from "../ui";

export function Onboard({ email, onCreated }: { email: string; onCreated: () => void }) {
  const [name, setName] = useState("Our house");
  const [budget, setBudget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const id = await createProject(name, budget ? Number(budget) : null);
      localStorage.setItem("projectId", id);
      onCreated();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <h1 className="text-2xl font-bold">Welcome</h1>
      <p className="mt-1 text-ink-soft">
        Signed in as <b>{email}</b>.
      </p>

      <div className="mt-6 rounded-2xl border border-line bg-surface p-4 text-sm text-ink-soft">
        <p>
          <b className="text-ink">Joining a family member&apos;s house?</b> Ask them to invite <b>{email}</b> from Settings, then reload this page.
        </p>
      </div>

      <form onSubmit={create} className="mt-6 space-y-4">
        <p className="font-semibold">Or start a new house</p>
        <Field label="House name">
          <Input value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <Field label="Total budget (₹, optional)" hint="You can set or change it later in Settings.">
          <Input type="number" inputMode="numeric" min={0} value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 4000000" />
        </Field>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Creating…" : "Create house"}
        </Button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
      <div className="mt-6 flex justify-center gap-4">
        <Button variant="ghost" onClick={() => location.reload()}>
          Reload
        </Button>
        <Button variant="ghost" onClick={() => supabase().auth.signOut()}>
          Sign out
        </Button>
      </div>
    </main>
  );
}
