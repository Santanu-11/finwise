"use client";

import { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { DEFAULT_CURRENCY, formatCompact, formatMoney, formatShort } from "@/lib/currency";
import type { Settings } from "@/lib/types";
import { useApi } from "./useApi";

type Account = {
  settings: Settings | null;
  error: string;
  setSettings: (settings: Settings) => void;
  reload: () => void;
};

const AccountContext = createContext<Account | null>(null);

/** Loads the settings once, so every page knows the user's currency. */
export function AccountProvider({ children }: { children: React.ReactNode }) {
  const { status } = useSession();
  const { data, error, setData, reload } = useApi<{ settings: Settings }>("/api/settings", status === "authenticated");
  const setSettings = useCallback((settings: Settings) => setData({ settings }), [setData]);
  const value = useMemo(
    () => ({ settings: data?.settings ?? null, error, setSettings, reload }),
    [data, error, setSettings, reload]
  );
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount() {
  const account = useContext(AccountContext);
  if (!account) throw new Error("useAccount needs an AccountProvider");
  return account;
}

/** For pages behind the login. Sends everyone else to the home page. */
export function useSignedIn() {
  const { status } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (status === "unauthenticated") router.push("/");
  }, [status, router]);
  return { signedIn: status === "authenticated", ...useAccount() };
}

/** Formats amounts in the user's home currency. */
export function useMoney() {
  const currency = useAccount().settings?.currency ?? DEFAULT_CURRENCY;
  return useMemo(
    () => ({
      currency,
      full: (n: number) => formatMoney(n, currency),
      short: (n: number) => formatShort(n, currency),
      compact: (n: number) => formatCompact(n, currency),
    }),
    [currency]
  );
}
