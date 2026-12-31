"use client";

import { AnimatePresence, motion } from "framer-motion";
import { snappy } from "@/lib/motion";
import { setThemeChoice } from "@/lib/theme";
import { useIsDark } from "../hooks/useTheme";
import Icon from "./Icon";

export default function ThemeToggle() {
  const dark = useIsDark();

  /** Uncovers the new theme in a circle that grows out of the button, where the browser can do that. */
  function toggle(e: React.MouseEvent<HTMLButtonElement>) {
    const next = dark ? "light" : "dark";
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setThemeChoice(next);
      return;
    }
    const box = e.currentTarget.getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document
      .startViewTransition(() => setThemeChoice(next))
      .ready.then(() =>
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
          { duration: 550, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" }
        )
      )
      .catch(() => {}); // a second click skips the first animation
  }

  const name = dark ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={name}
      title={name}
      className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full text-ink transition-colors hover:bg-hover"
    >
      <AnimatePresence initial={false}>
        <motion.span
          key={dark ? "sun" : "moon"}
          className="absolute inset-0 grid place-items-center"
          initial={{ y: 34, rotate: 90 }}
          animate={{ y: 0, rotate: 0 }}
          exit={{ y: -34, rotate: -90 }}
          transition={snappy}
        >
          <Icon name={dark ? "sun" : "moon"} />
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
