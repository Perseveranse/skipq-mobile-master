import { deleteItem, getItem, setItem } from "@/src/utils/storage";

export type UserRole = "passenger" | "agent" | "super_admin" | "driver";

function normalizeRole(role?: string | null): UserRole {
  if (role === "agent" || role === "driver") {
    return "agent";
  }
  if (role === "super_admin") {
    return "super_admin";
  }

  return "passenger";
}

export async function isLoggedIn(): Promise<boolean> {
  try {
    const token = await getItem("authToken");
    return !!token;
  } catch {
    return false;
  }
}

export async function signIn(token: string, phone?: string, role?: UserRole): Promise<void> {
  await setItem("authToken", token);

  if (phone) {
    await setItem("authPhone", phone);
  }

  await setItem("authRole", role ?? "passenger");
}

export async function signOut(): Promise<void> {
  try {
    await deleteItem("authToken");
  } catch {
    // ignore cleanup failures
  }

  try {
    await deleteItem("authPhone");
  } catch {
    // ignore cleanup failures
  }

  try {
    await deleteItem("authRole");
  } catch {
    // ignore cleanup failures
  }
}

export async function getToken(): Promise<string | null> {
  return getItem("authToken");
}

export async function getPhone(): Promise<string | null> {
  return getItem("authPhone");
}

export async function getRole(): Promise<UserRole> {
  const role = await getItem("authRole");
  return normalizeRole(role);
}

export default { isLoggedIn, signIn, signOut, getToken, getPhone, getRole };
