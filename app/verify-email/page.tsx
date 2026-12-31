"use client";

import { Suspense } from "react";
import ConfirmLink from "../components/ConfirmLink";
import { request } from "@/lib/client";
import { useAccount } from "../hooks/useAccount";

export default function VerifyEmailPage() {
  const { reload } = useAccount();
  return (
    <Suspense>
      <ConfirmLink
        title="Confirm your email"
        text="Only confirm if you signed up for FinWise yourself."
        button="Confirm email"
        done="Your email is confirmed."
        next={{ href: "/signin", name: "Continue to FinWise" }}
        onConfirm={async (token) => {
          await request("/api/auth/verify-email", "POST", { token });
          reload();
        }}
      />
    </Suspense>
  );
}
