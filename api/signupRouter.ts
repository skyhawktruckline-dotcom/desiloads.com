import { z } from "zod";
import { launchSignups } from "@db/schema";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";

export const signupRouter = createRouter({
  join: publicQuery.input(z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(320),
    company: z.string().trim().max(160).optional(),
    accountType: z.enum(["carrier", "broker", "fleet"]),
    plan: z.string().trim().min(2).max(60),
    currency: z.enum(["USD", "CAD"]),
  })).mutation(async ({ input }) => {
    const [{ id }] = await getDb().insert(launchSignups).values(input).$returningId();
    return { id };
  }),
});
