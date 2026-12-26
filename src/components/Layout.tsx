import { Link, Outlet, useLocation } from "react-router";
import { useMe } from "../lib/useMe";

export function Layout() {
  const me = useMe();
  const { pathname } = useLocation();
  const initial = (me.data?.name || me.data?.email || "?").charAt(0).toUpperCase();
  // Trip pages get a sidebar on wide screens and the section nav at the bottom on phones.
  const inTrip = /^\/trips\/(?!new$)[^/]+/.test(pathname);
  return (
    <div
      className={`mx-auto flex min-h-dvh flex-col px-4 pt-[max(0.75rem,env(safe-area-inset-top))] ${
        inTrip ? "max-w-3xl pb-[calc(6.5rem+env(safe-area-inset-bottom))]" : "max-w-3xl pb-[max(2rem,env(safe-area-inset-bottom))]"
      }`}
    >
      <header className="flex items-center justify-between py-3">
        <Link to="/" aria-label="Holiyays home" className="flex min-h-11 items-center gap-2.5">
          <img src="/icon.svg" alt="" className="h-8 w-8" width="32" height="32" />
          <span className="text-[1.15rem] font-extrabold tracking-[0.01em]">Holiyays</span>
        </Link>
        <Link
          to="/profile"
          aria-label="You and app settings"
          aria-current={pathname.startsWith("/profile") || pathname.startsWith("/vehicles") ? "page" : undefined}
          className="grid h-11 w-11 place-items-center rounded-full bg-cream font-extrabold text-[oklch(45%_0.09_75)] dark:text-[oklch(88%_0.09_95)] aria-[current=page]:ring-2 aria-[current=page]:ring-ink aria-[current=page]:ring-offset-2 aria-[current=page]:ring-offset-paper"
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
