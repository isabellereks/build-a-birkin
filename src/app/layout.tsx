import type { Metadata } from "next";
import { Bodoni_Moda, Hanken_Grotesk } from "next/font/google";
import { RunningHead } from "@/components/running-head";
import { Colophon } from "@/components/colophon";
import "./globals.css";

const display = Bodoni_Moda({
  variable: "--font-bodoni",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  display: "swap",
});

const text = Hanken_Grotesk({
  variable: "--font-hanken",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Build a Birkin",
    template: "%s · Build a Birkin",
  },
  description:
    "Compose a Birkin in three dimensions, browse a catalogue of every one, and bid against the estimate.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`}>
      <body>
        <RunningHead />
        {children}
        <Colophon />
      </body>
    </html>
  );
}
