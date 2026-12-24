"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type FormState, run } from "@/server/action";
import { verifyEmail } from "@/server/auth";
import { UserError } from "@/server/errors";
import { limit } from "@/server/rate-limit";

export async function confirmEmail(_: FormState, fd: FormData) {
  return run(fd, z.object({ token: z.string().min(20).max(100) }), async ({ token }) => {
    await limit("confirm", 20, 3600);
    if (!(await verifyEmail(token))) throw new UserError("This link has expired or was already used. Ask for a new one in your account settings.");
    revalidatePath("/account", "layout");
    return "Email confirmed.";
  });
}
