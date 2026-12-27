import type { Metadata } from "next";
import { Theme } from "@radix-ui/themes";
import { Barlow_Condensed, Geist } from "next/font/google";
import "@radix-ui/themes/styles.css";
import "./globals.css";

interface LayoutProps {
  children: React.ReactNode;
}

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const barlowCondensed = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "Hevy Progression | Training insights",
  description: "A clear view of your strength trends and next training steps.",
};

export default function RootLayout({ children }: LayoutProps) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${barlowCondensed.variable} h-full antialiased`}
    >
      <body>
        <Theme
          accentColor="teal"
          appearance="light"
          grayColor="sage"
          panelBackground="solid"
          radius="large"
        >
          {children}
        </Theme>
      </body>
    </html>
  );
}
