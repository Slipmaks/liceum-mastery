"use client";
// Cycles system → light → dark. The choice lives in localStorage; the inline script in app/layout.tsx applies it.
import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Choice = "system" | "light" | "dark";
const NEXT: Record<Choice, Choice> = { system: "light", light: "dark", dark: "system" };
const LABEL: Record<Choice, string> = { system: "як у системі", light: "світла", dark: "темна" };
const ICON = { system: Monitor, light: Sun, dark: Moon };

function read(): Choice {
  try {
    const t = localStorage.getItem("theme");
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

function subscribe(cb: () => void) {
  addEventListener("storage", cb);
  return () => removeEventListener("storage", cb);
}

export function ThemeToggle({ className }: { className?: string }) {
  const choice = useSyncExternalStore(subscribe, read, () => "system" as const);
  const Icon = ICON[choice];
  const label = `Тема: ${LABEL[choice]}. Змінити на «${LABEL[NEXT[choice]]}»`;

  function cycle() {
    try {
      if (NEXT[choice] === "system") localStorage.removeItem("theme");
      else localStorage.setItem("theme", NEXT[choice]);
    } catch {}
    // "storage" fires only in other tabs; dispatch it here so the layout script and this button update too.
    dispatchEvent(new Event("storage"));
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={cycle}
      aria-label={label}
      title={label}
      className={cn(className)}
    >
      <Icon aria-hidden />
    </Button>
  );
}
