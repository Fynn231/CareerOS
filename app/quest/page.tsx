import type { Metadata } from "next";
import { QuestDeck } from '@/components/quest/QuestDeck';

export default function Board() { return <QuestDeck />; }

export const metadata: Metadata = { title: "Quest Board (demo)" };
