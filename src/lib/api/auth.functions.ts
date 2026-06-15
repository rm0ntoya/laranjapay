import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const signupFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      email: z.string().email(),
      cpf: z.string(),
      password: z.string().min(8),
      username: z.string(),
      aceiteTermos: z.literal(true),
    }),
  )
  .handler(async ({ data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { signup } = await import("@/services/auth");
    const { setSession } = await import("@/lib/session");
    const { aceiteTermos, ...signupData } = data;
    const u = await signup(getDb(), signupData);
    await setSession(u.id);
    return { ok: true as const, userId: u.id };
  });

export const loginFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      identifier: z.string().min(1),
      password: z.string(),
    }),
  )
  .handler(async ({ data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { login } = await import("@/services/auth");
    const { setSession } = await import("@/lib/session");
    const u = await login(getDb(), data.identifier, data.password);
    if (!u) return { ok: false as const };
    await setSession(u.id);
    return { ok: true as const, userId: u.id };
  });

export const logoutFn = createServerFn({ method: "POST" }).handler(async () => {
  const { clearSession } = await import("@/lib/session");
  await clearSession();
  return { ok: true as const };
});

export const getUserIdFn = createServerFn({ method: "GET" }).handler(async () => {
  const { getUserId } = await import("@/lib/session");
  return { userId: (await getUserId()) ?? null };
});
