import Link from "next/link";

const links = [
  { href: "/", label: "The sale" },
  { href: "/catalogue", label: "Catalogue" },
  { href: "/nuancier", label: "Nuancier" },
  { href: "/reference", label: "Reference" },
];

/** The catalogue's running head: wordmark left, sections right, one hairline beneath. */
export function RunningHead() {
  return (
    <header className="border-b border-rule px-(--margin)">
      <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
        <Link href="/" className="shrink-0 whitespace-nowrap font-display text-[1.25rem] leading-none tracking-[-0.01em] sm:text-[1.375rem]">
          Build a <span className="italic">Birkin</span>
        </Link>
        <nav aria-label="Sections" className="w-full sm:w-auto">
          <ul className="flex justify-between whitespace-nowrap text-fact sm:justify-end sm:gap-8">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="catalogue-link">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
