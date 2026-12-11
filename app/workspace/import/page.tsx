import type { Metadata } from "next";
import { ImportPreview } from './ImportPreview';

export default function ImportPage() {
  return <ImportPreview />;
}

export const metadata: Metadata = { title: "Import preview" };
