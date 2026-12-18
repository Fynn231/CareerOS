import type { Metadata } from "next";
import { StartHere } from './StartHere';
import { sandboxEnabled } from '@/lib/supabase/sandbox.mjs';

export default function TutorialPage() {
  return <StartHere sandbox={sandboxEnabled()}/>;
}

export const metadata: Metadata = { title: "Quick start" };
