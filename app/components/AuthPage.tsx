import AuthArt from "./AuthArt";
import Notice from "./Notice";
import { input, label, textLink } from "./styles";

/** The frame around sign-in, sign-up and the pages that email links open. */
export default function AuthPage({
  title,
  intro,
  children,
  footer,
}: {
  title: string;
  intro?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <main className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-16">
      <div className="mx-auto w-full max-w-md space-y-7">
        <div>
          <h1 className="wide text-4xl font-bold leading-[1.05] text-ink sm:text-5xl">{title}</h1>
          {intro && <p className="mt-3 text-lg text-muted">{intro}</p>}
        </div>
        <div className="space-y-4">{children}</div>
        {footer && <p className="text-body">{footer}</p>}
      </div>
      <AuthArt />
    </main>
  );
}

export const authLink = textLink;

export function Field({ id, name, help, ...props }: { id: string; name: string; help?: string } & React.ComponentProps<"input">) {
  return (
    <div>
      <label htmlFor={id} className={label}>
        {name}
      </label>
      <input
        id={id}
        required
        aria-describedby={help ? `${id}-help` : undefined}
        className={input}
        {...props}
      />
      {help && (
        <p id={`${id}-help`} className="mt-1.5 text-sm text-muted">
          {help}
        </p>
      )}
    </div>
  );
}

export function Or() {
  return (
    <div className="flex items-center gap-3 text-muted">
      <span className="h-px grow bg-line" />
      or
      <span className="h-px grow bg-line" />
    </div>
  );
}

export const BrokenLink = () => <Notice>This link isn&apos;t complete. Open it again from the email.</Notice>;
