const PATHS = {
  dashboard: "M3 12c4 0 5-7 9-7h9M3 12h18M3 12c4 0 5 7 9 7h9",
  ask: "M5 4.500h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM7.500 12.500c3.500 0 4-4 9-4",
  budgets: "M4 6h16M4 12h10M4 18h13M17 9.5v5M20 15.5v5",
  goals: "M12 4a2 2 0 0 1 2 2c4 .8 6.500 4.200 6.500 8 0 4-3.500 6.500-8.500 6.500S3.500 18 3.500 14c0-3.800 2.500-7.200 6.500-8a2 2 0 0 1 2-2zM9 10h6",
  insights: "M12 3v4M12 17v4M3 12h4M17 12h4M12 8.500l1.200 2.300L15.500 12l-2.300 1.200L12 15.500l-1.200-2.300L8.500 12l2.300-1.200z",
  settings: "M4 8h9M19 8h1M4 16h1M11 16h9M16 5.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5zM8 13.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5z",
  sun: "M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2v2M12 20v2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M2 12h2M20 12h2M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400",
  moon: "M20 14.500A8 8 0 1 1 9.500 4a6.500 6.500 0 0 0 10.500 10.500z",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  file: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h4",
};

export type IconName = keyof typeof PATHS;

export default function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** One stream that splits into three. */
export function Logo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" strokeLinecap="round" aria-hidden="true">
      <path d="M3 16C14 16 14 6 29 6" stroke="#e0218a" strokeWidth="6" />
      <path d="M3 16C14 16 14 26 29 26" stroke="#00a3bf" strokeWidth="6" />
      <path d="M3 16h26" stroke="#ffc233" strokeWidth="6" />
    </svg>
  );
}
