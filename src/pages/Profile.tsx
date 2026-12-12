import { useState, useEffect, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { api } from "../lib/api";
import { useMe } from "../lib/useMe";
import { Field, FormError, Loading } from "../components/ui";

export function Profile() {
  const me = useMe();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  useEffect(() => setName(me.data?.name ?? ""), [me.data?.name]);
  const save = useMutation({
    mutationFn: api.updateMe,
    onSuccess: (data) => qc.setQueryData(["me"], data),
  });
  if (me.isPending) return <Loading />;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(name);
  };
  return (
    <div className="space-y-6">
      <h1 className="text-[1.75rem] font-extrabold leading-tight tracking-tight">You &amp; settings</h1>
      <form onSubmit={submit} className="card space-y-5 p-5">
        <div>
          <p className="label">Signed in as</p>
          <p className="font-mono">{me.data?.email}</p>
        </div>
        <Field label="Your name" hint="Shown to other people on your trips.">
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Dom" />
        </Field>
        <FormError error={save.error} />
        <div className="flex items-center gap-3">
          <button className="btn btn-primary" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</button>
          {save.isSuccess && <span className="label text-ok">Saved</span>}
        </div>
      </form>
      <h2 className="label">App settings</h2>
      <Link to="/vehicles" className="card flex min-h-16 items-center justify-between p-4">
        <span>
          <span className="block text-lg font-extrabold">My vehicles</span>
          <span className="block text-sm text-muted">Cars, vans and bikes you use across trips</span>
        </span>
        <span className="text-muted">→</span>
      </Link>
      <a href="/cdn-cgi/access/logout" className="btn">Sign out</a>
    </div>
  );
}
