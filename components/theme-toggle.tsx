"use client";

import { useEffect, useState } from "react";
import { Sun, Moon, Monitor } from "lucide-react";

type Theme = "light" | "dark" | "auto";

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("auto");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const stored = localStorage.getItem("theme") as Theme | null;
    const initial = stored || "auto";
    setTheme(initial);
    applyTheme(initial);
  }, []);

  const applyTheme = (t: Theme) => {
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = t === "auto" ? prefersDark : t === "dark";
    if (isDark) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  };

  const cycleTheme = () => {
    const next: Theme = theme === "light" ? "dark" : theme === "dark" ? "auto" : "light";
    setTheme(next);
    localStorage.setItem("theme", next);
    applyTheme(next);
  };

  const getIcon = () => {
    if (!mounted) return <Sun className="h-4 w-4" />;
    if (theme === "dark") return <Sun className="h-4 w-4 text-foreground" />;
    if (theme === "light") return <Moon className="h-4 w-4 text-foreground" />;
    return <Monitor className="h-4 w-4 text-foreground" />;
  };

  const getLabel = () => {
    if (theme === "dark") return "Dark mode";
    if (theme === "light") return "Light mode";
    return "Auto (system)";
  };

  if (!mounted) {
    return (
      <button
        className="p-2 rounded-md border border-border hover:bg-accent transition-colors cursor-pointer"
        aria-label="Toggle theme"
      >
        <Sun className="h-4 w-4" />
      </button>
    );
  }

  return (
    <button
      onClick={cycleTheme}
      className="p-2 rounded-md border border-border hover:bg-accent transition-colors cursor-pointer"
      aria-label={getLabel()}
      title={getLabel()}
    >
      {getIcon()}
    </button>
  );
}
