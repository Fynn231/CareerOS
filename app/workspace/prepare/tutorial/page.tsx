import type { Metadata } from "next";
import { TutorialPanel } from "./tutorial-panel";

export default function TutorialPage() {
  return <TutorialPanel />;
}

export const metadata: Metadata = { title: "Quick start" };
