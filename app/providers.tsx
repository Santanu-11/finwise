"use client";
import { MotionConfig } from "framer-motion";
import { SessionProvider } from "next-auth/react";
import { AccountProvider } from "./hooks/useAccount";
import { ChatProvider } from "./hooks/useChat";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AccountProvider>
        {/* Follows the device's "reduce motion" setting. */}
        <MotionConfig reducedMotion="user">
          <ChatProvider>{children}</ChatProvider>
        </MotionConfig>
      </AccountProvider>
    </SessionProvider>
  );
}
