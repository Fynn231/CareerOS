import type { Metadata } from "next";
import { QuestDeck } from '@/components/quest/QuestDeck';

export const metadata: Metadata = { title: "Quest Board (demo)" };

export default function QuestPage() {
  return <QuestDeck />;
}
