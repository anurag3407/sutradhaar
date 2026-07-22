"use client";

/** Global navigation across all views. Mobile-first: brand + a horizontally
 *  scrollable pill row, active item highlighted. */
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS: { href: string; label: string }[] = [
  { href: "/", label: "Overview" },
  { href: "/copilot", label: "Copilot" },
  { href: "/graph", label: "Graph" },
  { href: "/rca", label: "RCA" },
  { href: "/compliance", label: "Compliance" },
  { href: "/lessons", label: "Lessons" },
  { href: "/capture", label: "Capture" },
  { href: "/eval", label: "Eval" },
  { href: "/about", label: "About" },
];

export function TopNav() {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <nav className="z-20 flex shrink-0 items-center gap-2 border-b border-neutral-800 bg-neutral-950/95 px-3 py-1.5 backdrop-blur">
      <Link href="/" className="flex shrink-0 items-center gap-1.5 pr-1">
        <span className="text-base font-semibold tracking-tight text-neutral-50">सूत्रधार</span>
        <span className="hidden text-xs text-neutral-500 sm:inline">Sutradhaar</span>
      </Link>
      <div className="flex flex-1 items-center gap-1 overflow-x-auto">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
              isActive(l.href)
                ? "bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40"
                : "text-neutral-400 hover:bg-neutral-800/70 hover:text-neutral-100"
            }`}
          >
            {l.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
