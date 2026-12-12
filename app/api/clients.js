import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";

// Shared server-side clients for the API routes.

// Reads OPENAI_API_KEY from the environment
export const openai = new OpenAI();

// The service role key bypasses row level security, so this client must only
// ever be used on the server, and every query must filter by the signed-in user.
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);
