"use server";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getOrCreateDefaultGroup } from "@/lib/default-group";

const SignUpSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Username must be at least 3 characters")
    .max(24, "Username must be at most 24 characters")
    .regex(
      /^[a-z0-9_]+$/,
      "Username can only contain lowercase letters, numbers, and underscores"
    ),
  displayName: z
    .string()
    .trim()
    .min(1, "Display name is required")
    .max(40, "Display name must be at most 40 characters"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export type SignUpState = {
  success: boolean;
  error?: string;
  fieldErrors?: Partial<Record<"username" | "displayName" | "password", string>>;
};

export async function signUpAction(
  _prevState: SignUpState,
  formData: FormData
): Promise<SignUpState> {
  const parsed = SignUpSchema.safeParse({
    username: formData.get("username"),
    displayName: formData.get("displayName"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    const fieldErrors: SignUpState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as keyof NonNullable<SignUpState["fieldErrors"]>;
      if (!fieldErrors[field]) fieldErrors[field] = issue.message;
    }
    return { success: false, fieldErrors };
  }

  const { username, displayName, password } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) {
    return {
      success: false,
      fieldErrors: { username: "That username is already taken" },
    };
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const defaultGroup = await getOrCreateDefaultGroup();

  await prisma.user.create({
    data: {
      username,
      displayName,
      passwordHash,
      groups: {
        create: { groupId: defaultGroup.id },
      },
    },
  });

  return { success: true };
}
