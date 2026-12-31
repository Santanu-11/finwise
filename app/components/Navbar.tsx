"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { signOut, useSession } from "next-auth/react";
import { DEMO_EMAIL } from "@/lib/demoAccount";
import { snappy } from "@/lib/motion";
import { signInAsDemo } from "@/lib/signIn";
import Icon, { Logo, type IconName } from "./Icon";
import { accent, primary, secondary } from "./styles";
import ThemeToggle from "./ThemeToggle";

const LINKS: { href: string; name: string; short?: string; icon: IconName }[] = [
  { href: "/dashboard", name: "Dashboard", short: "Home", icon: "dashboard" },
  { href: "/ask", name: "Ask", icon: "ask" },
  { href: "/budgets", name: "Budgets", icon: "budgets" },
  { href: "/goals", name: "Goals", icon: "goals" },
  { href: "/insights", name: "Insights", icon: "insights" },
  { href: "/settings", name: "Settings", icon: "settings" },
];

const small = "px-4! py-2!";

export default function Navbar() {
  const { data: session } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  async function handleDemoLogin() {
    try {
      await signInAsDemo();
      router.push("/dashboard");
    } catch {
      router.push("/signin?error=Demo");
    }
  }

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-canvas/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:px-6 lg:px-8">
          <Link href="/" className="group mr-auto flex items-center gap-2 text-ink">
            <Logo className="h-8 w-8 transition-transform duration-500 group-hover:rotate-180" />
            <span className={`wide text-xl font-bold ${session ? "max-[420px]:hidden" : "hidden sm:inline"}`}>FinWise</span>
          </Link>

          {session && (
            <nav aria-label="Main" className="hidden lg:flex">
              {LINKS.map((l) => {
                const current = pathname === l.href;
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    aria-current={current ? "page" : undefined}
                    className={`relative rounded-full px-4 py-2 font-medium transition-colors ${current ? "text-canvas" : "text-body hover:text-ink"}`}
                  >
                    {current && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-ink" transition={snappy} />}
                    <span className="relative">{l.name}</span>
                  </Link>
                );
              })}
            </nav>
          )}

          {session?.user?.email === DEMO_EMAIL && (
            <span className="ml-2 whitespace-nowrap rounded-full bg-sun px-3 py-1 text-sm font-semibold text-[#05303a]">Demo</span>
          )}
          <ThemeToggle />
          {session ? (
            <button className={`${secondary} ${small}`} onClick={() => signOut({ callbackUrl: "/" })}>
              Logout
            </button>
          ) : (
            <>
              <Link href="/signin" className="whitespace-nowrap rounded-full px-2 py-2 font-semibold text-ink transition-colors hover:bg-hover sm:px-4">
                Sign In
              </Link>
              <Link href="/signup" className={`${primary} ${small} hidden! sm:inline-flex!`}>
                Sign Up
              </Link>
              <button onClick={handleDemoLogin} className={`${accent} ${small}`}>
                Try Demo
              </button>
            </>
          )}
        </div>
      </header>

      {session && (
        // Within reach of the thumb on phones and tablets.
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
          <div className="mx-auto flex max-w-lg">
            {LINKS.map((l) => {
              const current = pathname === l.href;
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={current ? "page" : undefined}
                  className={`relative flex flex-1 flex-col items-center gap-1 pb-2 pt-2.5 text-[0.8125rem] font-medium leading-none transition-colors ${current ? "text-ink" : "text-muted"}`}
                >
                  {current && <motion.span layoutId="tab-line" className="absolute inset-x-3 top-0 h-1 rounded-b-full bg-action" transition={snappy} />}
                  <motion.span animate={{ y: current ? -1 : 0, scale: current ? 1.12 : 1 }} transition={snappy}>
                    <Icon name={l.icon} className="h-6 w-6" />
                  </motion.span>
                  {l.short ?? l.name}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
}
