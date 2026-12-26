import { supabase } from "@/app/api/clients";
import { UserError } from "@/app/api/errors";

// Counts one use of `kind` ("message" or "addition") for the user today, unless
// they've already reached `limit`. Returns true if the use is allowed.
// The count is kept by the use_quota function (supabase/migrations/*_usage_limits.sql), which
// checks and increments in one step, so parallel requests can't slip past it.
export async function takeQuota(userId, kind, limit) {
  const { data, error } = await supabase.rpc("use_quota", {
    p_user_id: userId,
    p_kind: kind,
    p_limit: limit,
  });
  if (error) {
    console.error("Usage check failed:", error);
    throw new UserError("Couldn't check your daily limit. Please try again.");
  }
  return data === true;
}

// Gives back a use counted by takeQuota, for a message that got no answer.
// Never throws: at worst, the message stays counted.
export async function returnQuota(userId, kind) {
  const { error } = await supabase.rpc("return_quota", { p_user_id: userId, p_kind: kind });
  if (error) console.error("Couldn't give back a use:", error);
}
