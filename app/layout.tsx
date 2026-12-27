import type { Metadata } from "next";
import localFont from "next/font/local";
import { Theme } from "@radix-ui/themes";
import "@radix-ui/themes/styles.css";
import "./globals.css";

interface LayoutProps {
  children: React.ReactNode;
}

const ibmPlexSans = localFont({
  src: [
    { path: "./fonts/IBMPlexSans-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/IBMPlexSans-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-plex-sans",
  display: "swap",
  fallback: ["Arial", "sans-serif"],
});

export const metadata: Metadata = {
  title: "Hevy Progression | Routine analysis",
  description:
    "Review logged working sets, understand routine suggestions, and keep a recoverable path for every update.",
};

export default function RootLayout({ children }: LayoutProps) {
  return (
    <html
      lang="en"
      className={`${ibmPlexSans.variable} h-full antialiased`}
    >
      <body>
        <Theme
          accentColor="teal"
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
