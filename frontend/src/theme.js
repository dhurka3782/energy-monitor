import { createContext, useContext } from "react";

// Recharts takes colours as JS props (CSS variables do not work in SVG attributes), so keep a palette per theme.
export const ThemeContext = createContext("dark");
export const useThemeName = () => useContext(ThemeContext);

export const PALETTE = {
  dark:  { tick: "#7a8899", grid: "rgba(255,255,255,.07)", tipBg: "rgba(18,26,36,.95)", tipBorder: "rgba(255,255,255,.1)", dotStroke: "#080c12", primary: "#22d3ee", danger: "#f87171", bar: "#22d3ee" },
  light: { tick: "#475569", grid: "rgba(15,23,42,.1)", tipBg: "rgba(255,255,255,.97)", tipBorder: "rgba(15,23,42,.15)", dotStroke: "#f1f5f9", primary: "#0e7490", danger: "#b91c1c", bar: "#0e7490" },
};
