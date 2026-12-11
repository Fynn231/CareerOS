import type { Metadata } from "next";
import { HelpPanel } from "./help-panel";

export default function HelpPage() {
  return <HelpPanel />;
}

export const metadata: Metadata = { title: "Help" };
