import React, { createContext, useContext, useEffect, useState } from "react";

export type Theme = "noc-dark" | "noc-blue" | "noc-matrix" | "noc-amber" | "noc-purple" | "light";

export const THEMES: { id: Theme; label: string; color: string; description: string }[] = [
  { id: "noc-dark",   label: "NOC Cyan",   color: "#00CCCC", description: "Default dark cyan" },
  { id: "noc-blue",   label: "NOC Blue",   color: "#3B82F6", description: "Deep cobalt blue" },
  { id: "noc-matrix", label: "Matrix",     color: "#00CC00", description: "Terminal green" },
  { id: "noc-amber",  label: "NOC Amber",  color: "#F59E0B", description: "Amber / gold" },
  { id: "noc-purple", label: "NOC Purple", color: "#A855F7", description: "Violet / purple" },
  { id: "light",      label: "Light",      color: "#0EA5E9", description: "Light mode" },
];

const STORAGE_KEY = "noc-theme";

interface ThemeContextValue {
  theme: Theme;
  setTheme: (t: Theme) => void;
  themes: typeof THEMES;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "noc-dark",
  setTheme: () => {},
  themes: THEMES,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY) as Theme | null;
      if (stored && THEMES.find(t => t.id === stored)) return stored;
    } catch {}
    return "noc-dark";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try { localStorage.setItem(STORAGE_KEY, theme); } catch {}
  }, [theme]);

  const setTheme = (t: Theme) => setThemeState(t);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, themes: THEMES }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
