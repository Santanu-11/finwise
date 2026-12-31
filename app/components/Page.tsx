/** The frame of every page behind the login. */
export default function Page({
  title,
  intro,
  actions,
  narrow,
  children,
}: {
  title: string;
  intro: string;
  actions?: React.ReactNode;
  narrow?: boolean;
  children: React.ReactNode;
}) {
  return (
    <main className={`mx-auto w-full px-4 py-8 sm:px-6 sm:py-12 lg:px-8 ${narrow ? "max-w-3xl" : "max-w-6xl"}`}>
      <div className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="wide text-4xl font-bold leading-none text-ink sm:text-5xl">{title}</h1>
          <p className="mt-3 max-w-xl text-lg leading-snug text-muted">{intro}</p>
        </div>
        {actions}
      </div>
      <div className="space-y-6">{children}</div>
    </main>
  );
}

/** Holds the place of what is still loading. */
export function Loading({ text }: { text: string }) {
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">{text}</span>
      <div className="skeleton h-72" />
      <div className="grid gap-6 md:grid-cols-2">
        <div className="skeleton h-40" />
        <div className="skeleton h-40" style={{ animationDelay: "0.15s" }} />
      </div>
    </div>
  );
}
