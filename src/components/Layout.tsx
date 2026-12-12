import { Link, Outlet, useLocation } from "react-router";
import { useMe } from "../lib/useMe";

const NAV = [
  { to: "/", label: "Trips", end: true, icon: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { to: "/vehicles", label: "Vehicles", icon: "M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 17h6M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" },
  { to: "/profile", label: "Me", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" },
];

export function Layout() {
  const me = useMe();
  const { pathname } = useLocation();
  const initial = (me.data?.name || me.data?.email || "?").charAt(0).toUpperCase();
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between py-3">
        <Link to="/" className="flex min-h-11 items-center gap-2.5">
          <span className="inline-block h-6 w-6 rounded-[50%_50%_50%_8px] bg-leaf" aria-hidden />
          <span className="text-[0.95rem] font-extrabold tracking-[0.18em]">TRIP LOG</span>
        </Link>
        <Link to="/profile" aria-label="Your profile" className="grid h-11 w-11 place-items-center rounded-full bg-cream font-extrabold text-[#8a5a00]">
          {initial}
        </Link>
      </header>
      <main className="flex-1 pt-2">
        <Outlet />
      </main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 bg-card/95 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-8px_30px_rgb(63_65_78/0.08)] backdrop-blur"
      >
        <ul className="mx-auto flex max-w-md justify-around">
          {NAV.map((n) => (
            <li key={n.to}>
              <Link
                to={n.to}
                aria-current={(n.end ? pathname === "/" || pathname.startsWith("/trips") : pathname.startsWith(n.to)) ? "page" : undefined}
                className="group flex min-w-16 flex-col items-center gap-1 text-xs font-semibold text-muted aria-[current=page]:text-forest">
                <span className="grid h-11 w-11 place-items-center rounded-2xl transition-colors group-aria-[current=page]:bg-leaf group-aria-[current=page]:text-white group-aria-[current=page]:shadow-[0_6px_14px_rgb(127_183_126/0.45)]">
                  <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d={n.icon} />
                  </svg>
                </span>
                {n.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
