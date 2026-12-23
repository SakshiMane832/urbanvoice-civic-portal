import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "UrbanVoice — Speak Up & Stay Informed",
  description: "Citizen civic portal for reporting issues, tracking resolutions, and receiving city announcements. Admin portal with multi-role ward scoping and notification center.",
  keywords: ["civic-tech", "egov", "citizen-engagement", "Next.js", "OpenStreetMap", "issue-tracking"],
  authors: [{ name: "UrbanVoice" }],
  openGraph: {
    title: "UrbanVoice — Citizen Civic Portal",
    description: "Report issues, track tickets, view city announcements — with admin multi-role access and live notifications",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
