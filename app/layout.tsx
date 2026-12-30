import type { Metadata } from "next";
import { CareerShell } from "@/components/CareerShell";
import { ThemeScript } from "@/components/ThemeScript";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "CareerOS | Career command center",
    template: "%s | CareerOS",
  },
  description:
    "Explore fictional roles, work on local application preparation, and manage private account records in CareerOS. Demo exploration never submits applications.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head><ThemeScript /></head>
      <body className="min-h-full font-sans">
        <CareerShell>{children}</CareerShell>
      </body>
    </html>
  );
}