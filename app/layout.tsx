import type { Metadata, Viewport } from "next";
import { Anton, Geist_Mono, Hanken_Grotesk } from "next/font/google";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const body = Hanken_Grotesk({ variable: "--font-body", subsets: ["latin"], display: "swap" });
const display = Anton({ variable: "--font-display", weight: "400", subsets: ["latin"], display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "FoodTrace — Intelligent Food Traceability & Safety", template: "%s · FoodTrace" },
  description:
    "Every ingredient has a story. Every product has a history. Trace food from farm to fork and run recalls in minutes.",
};

export const viewport: Viewport = { themeColor: "#060a08" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${body.variable} ${display.variable} dark ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-background font-sans text-foreground">
        <ThemeProvider>
          {children}
          <Toaster position="bottom-right" richColors closeButton />
        </ThemeProvider>
      </body>
    </html>
  );
}
