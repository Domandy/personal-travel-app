import type { ReactNode } from "react";
import { ROLE_HINTS, ROLE_LABELS, type Role } from "../../shared/types";

export function RoleStamp({ role }: { role: Role }) {
  const color = role === "owner" ? "text-accent-ink" : role === "participant" ? "text-ink" : "text-muted";
  return (
    <span className={`stamp ${color}`} title={ROLE_HINTS[role]}>
      {ROLE_LABELS[role]}
    </span>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16" role="status">
      <span className="h-3 w-3 animate-ping rounded-full bg-accent" />
      <span className="label">{label}…</span>
    </div>
  );
}

export function ErrorState({ error, action }: { error: unknown; action?: ReactNode }) {
  const message = error instanceof Error ? error.message : "Something went wrong";
  return (
    <div className="card mx-auto my-10 max-w-md p-6 text-center">
      <p className="label mb-2 text-danger">Error</p>
      <p className="mb-4">{message}</p>
      {action}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-[10px] border-[1.5px] border-dashed border-ink/40 px-6 py-10 text-center">
      <p className="font-display text-xl">{title}</p>
      {children && <div className="mt-2 text-muted">{children}</div>}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label mb-1.5 block">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}
    </label>
  );
}

export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p className="rounded-md border-[1.5px] border-danger bg-danger/5 px-3 py-2 text-sm text-danger" role="alert">
      {error instanceof Error ? error.message : String(error)}
    </p>
  );
}
