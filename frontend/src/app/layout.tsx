import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const chakra = localFont({
  src: [
    { path: "../fonts/chakra-petch-500.woff2", weight: "500", style: "normal" },
    { path: "../fonts/chakra-petch-600.woff2", weight: "600", style: "normal" },
    { path: "../fonts/chakra-petch-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-chakra",
  display: "swap",
  preload: true,
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

// One variable file covers 400–600; keeps the payload at ~31 KB.
const jetbrains = localFont({
  src: [{ path: "../fonts/jetbrains-mono-400-600.woff2", weight: "400 600", style: "normal" }],
  variable: "--font-jetbrains",
  display: "swap",
  preload: true,
  fallback: ["ui-monospace", "SFMono-Regular", "Consolas", "monospace"],
});

export const metadata: Metadata = {
  title: {
    default: "Homelab Deck · Panel",
    template: "%s · Homelab Deck",
  },
  description:
    "Panel de operaciones del homelab: Raspberry Pi, Docker, Tailscale y copias.",
};

export const viewport: Viewport = {
  themeColor: "#05060A",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={`${chakra.variable} ${jetbrains.variable}`}>
      <body>{children}</body>
    </html>
  );
}
