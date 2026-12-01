import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "IMPOSTER — Find the liar",
  description: "An online bilingual social deduction game with Classic and Text discussion modes.",
  applicationName: "IMPOSTER"
};
export const viewport: Viewport = { themeColor: "#0c0914", width: "device-width", initialScale: 1 };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
