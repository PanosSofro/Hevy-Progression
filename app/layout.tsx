import type { Metadata } from "next";
import localFont from "next/font/local";
import { Theme } from "@radix-ui/themes";
import "@radix-ui/themes/styles.css";
import "./globals.css";

interface LayoutProps {
  children: React.ReactNode;
}

const aldone = localFont({
  src: [
    { path: "./fonts/Aldone-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/Aldone-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-aldone",
  display: "swap",
  fallback: ["Arial", "sans-serif"],
});

export const metadata: Metadata = {
  title: "Hevy Progression | Strength signal",
  description:
    "Review logged working sets, understand routine suggestions, and keep a recoverable path for every update.",
};

export default function RootLayout({ children }: LayoutProps) {
  return (
    <html
      lang="en"
      className={`${aldone.variable} h-full antialiased`}
    >
      <body>
        <Theme
          accentColor="gray"
          appearance="dark"
          grayColor="gray"
          panelBackground="solid"
          radius="large"
        >
          {children}
        </Theme>
      </body>
    </html>
  );
}
