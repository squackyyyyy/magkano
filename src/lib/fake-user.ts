type Env = { NODE_ENV?: string; E2E_FAKE_USER?: string; E2E_ALLOW_FAKE?: string };

/**
 * Test-only sign-in for screenshots. Needs NODE_ENV other than production AND an explicit
 * E2E_ALLOW_FAKE=1, so a stray E2E_FAKE_USER can never open the app on its own.
 */
export function fakeUserEmail(env: Env = process.env as Env): string | undefined {
  if (env.NODE_ENV === "production" || env.E2E_ALLOW_FAKE !== "1") return undefined;
  return env.E2E_FAKE_USER || undefined;
}
