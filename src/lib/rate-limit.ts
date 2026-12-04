interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const globalForRateLimit = global as unknown as {
  loginAttempts?: Map<string, RateLimitEntry>;
};

const loginAttempts = globalForRateLimit.loginAttempts || new Map<string, RateLimitEntry>();
globalForRateLimit.loginAttempts = loginAttempts;

const WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const MAX_ATTEMPTS = 10;

function cleanupExpired(now: number) {
  if (loginAttempts.size < 500) return;
  loginAttempts.forEach((entry, key) => {
    if (entry.resetAt <= now) {
      loginAttempts.delete(key);
    }
  });
}

export function checkLoginRateLimit(key: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  cleanupExpired(now);

  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (entry.count >= MAX_ATTEMPTS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordFailedLoginAttempt(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);

  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(key, {
      count: 1,
      resetAt: now + WINDOW_MS,
    });
    return;
  }

  entry.count += 1;
}

export function clearLoginAttempts(key: string): void {
  loginAttempts.delete(key);
}
