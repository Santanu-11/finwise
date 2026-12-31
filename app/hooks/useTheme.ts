"use client";

import { useSyncExternalStore } from "react";
import { getThemeChoice, isDark, onThemeChange } from "@/lib/theme";

export const useIsDark = () => useSyncExternalStore(onThemeChange, isDark, () => false);
export const useThemeChoice = () => useSyncExternalStore(onThemeChange, getThemeChoice, () => "system" as const);
