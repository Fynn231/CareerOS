import { createBrowserClient } from "@supabase/ssr";
import { transportOptions } from "@/lib/supabase/sandbox.mjs";
import { getSupabasePublicConfig } from "./config";

export const createSupabaseBrowserClient = () => {
  const config = getSupabasePublicConfig();
  if (!config) return null;
  return createBrowserClient(config.url, config.anonKey, transportOptions());
};