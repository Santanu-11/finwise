"use client";

import { signIn } from "next-auth/react";
import { secondary } from "./styles";

export default function GoogleButton({ children }: { children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => signIn("google", { callbackUrl: "/dashboard" })}
      className={`${secondary} flex w-full items-center justify-center gap-2`}
    >
      {children}
    </button>
  );
}
