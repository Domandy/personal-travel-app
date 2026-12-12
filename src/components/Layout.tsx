import { Link, Outlet } from "react-router";
import { useMe } from "../lib/useMe";

export function Layout() {
  const me = useMe();
  const initial = (me.data?.name || me.data?.email || "?").charAt(0).toUpperCase();
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between py-3">
        <Link to="/" className="flex items-baseline gap-2">
          <span className="inline-block h-3.5 w-3.5 translate-y-[1px] rounded-full bg-accent ring-[1.5px] ring-ink" />
          <span className="font-display text-2xl italic leading-none">Trip Log</span>
        </Link>
        <Link
          to="/profile"
          aria-label="Your profile"
          className="grid h-10 w-10 place-items-center rounded-full border-[1.5px] border-ink bg-card font-mono text-sm shadow-[var(--shadow-hard-sm)]"
        >
          {initial}
        </Link>
      </header>
      <main className="flex-1 pt-2">
        <Outlet />
      </main>
    </div>
  );
}
