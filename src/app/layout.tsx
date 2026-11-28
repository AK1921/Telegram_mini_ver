import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { HelpChatbotModal } from "@/components/help/HelpChatbotModal";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Telegram Management Portal",
  description: "Telegram Bot API Management, Shared Inbox, Automation & Integrations Portal",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={`${inter.className} min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased`}>
        {children}
        <HelpChatbotModal />
      </body>
    </html>
  );
}

