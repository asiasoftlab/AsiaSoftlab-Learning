interface RoleCacheEntry {
  role: string;
  expiresAt: number;
}

const DEFAULT_ROLE_CACHE_TTL_MS = 60_000;

function getRoleCacheTtlMs(): number {
  const parsed = Number(process.env.ROLE_CACHE_TTL_MS);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_ROLE_CACHE_TTL_MS;
}

/**
 * In-memory per-process TTL cache for user roles.
 * Note: In multi-instance deployments (e.g., PM2 cluster mode or horizontal scaling),
 * invalidation only clears the local process cache; use a shared pub/sub (e.g., Redis)
 * if immediate cross-instance invalidation is required.
 */
const roleCache = new Map<string, RoleCacheEntry>();
const inFlightRoleLookups = new Map<string, Promise<string | null>>();

export function getCachedUserRole(userId: string): string | null {
  const entry = roleCache.get(userId);
  if (!entry) {
    return null;
  }
  if (Date.now() >= entry.expiresAt) {
    roleCache.delete(userId);
    return null;
  }
  return entry.role;
}

export function setCachedUserRole(userId: string, role: string, ttlMs = getRoleCacheTtlMs()): void {
  if (!userId || !role) {
    return;
  }
  roleCache.set(userId, {
    role,
    expiresAt: Date.now() + ttlMs,
  });
}

export function invalidateUserRoleCache(userId: string): void {
  if (!userId) return;
  roleCache.delete(userId);
  inFlightRoleLookups.delete(userId);
}

export function clearAllRoleCache(): void {
  roleCache.clear();
  inFlightRoleLookups.clear();
}

export async function getOrFetchUserRole(
  userId: string,
  fetcher: () => Promise<string | null>,
  ttlMs = getRoleCacheTtlMs(),
): Promise<string | null> {
  const cached = getCachedUserRole(userId);
  if (cached !== null) {
    return cached;
  }

  const existingInFlight = inFlightRoleLookups.get(userId);
  if (existingInFlight) {
    return existingInFlight;
  }

  const lookupPromise = (async () => {
    try {
      const role = await fetcher();
      if (role) {
        setCachedUserRole(userId, role, ttlMs);
      }
      return role;
    } finally {
      inFlightRoleLookups.delete(userId);
    }
  })();

  inFlightRoleLookups.set(userId, lookupPromise);
  return lookupPromise;
}
