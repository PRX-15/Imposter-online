import type { Metadata, Viewport } from "next";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import "@fontsource/noto-sans-devanagari/devanagari-700.css";
import "./globals.css";
import "./themes.css";
import { APPEARANCE_SCRIPT } from "../lib/appearance";

export const metadata: Metadata = {
  title: "IMPOSTER — Find the liar",
  description: "An online social deduction word game in English and Hindi, with IRL and Text discussion modes.",
  applicationName: "IMPOSTER"
};
export const viewport: Viewport = { themeColor: "#0c0914", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-material="clay" data-mode="dark" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_SCRIPT }} />{children}</body>
    </html>
  );
}
