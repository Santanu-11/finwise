"use client";

import { Suspense } from "react";
import ConfirmLink from "../components/ConfirmLink";
import { request } from "@/lib/client";

export default function UnsubscribePage() {
  return (
    <Suspense>
      <ConfirmLink
        title="Weekly digest"
        text="Do you want to stop getting the weekly digest?"
        button="Turn it off"
        done="The weekly digest is off. You can turn it on again in Settings."
        next={{ href: "/settings", name: "Open settings" }}
        onConfirm={(token) => request(`/api/unsubscribe?token=${encodeURIComponent(token)}`, "POST")}
      />
    </Suspense>
  );
}
