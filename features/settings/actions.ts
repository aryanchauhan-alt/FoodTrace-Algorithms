"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type ProfileState = { status: "idle" | "error" | "success"; message?: string };

const schema = z.object({ fullName: z.string().trim().min(2, "Enter your full name").max(80) });

/** Users may change their own display name. RLS limits the update to their own row; a trigger blocks role changes. */
export async function updateProfile(_: ProfileState, formData: FormData): Promise<ProfileState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const id = claims?.claims?.sub;
  if (!id) return { status: "error", message: "Your session has expired. Sign in again." };
  const { error } = await supabase.from("profile").update({ full_name: parsed.data.fullName }).eq("id", id);
  if (error) return { status: "error", message: error.message };
  revalidatePath("/app", "layout");
  return { status: "success", message: "Profile updated." };
}
