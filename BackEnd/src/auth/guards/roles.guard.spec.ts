import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { clearAllRoleCache, invalidateUserRoleCache } from '../role-cache';

describe('RolesGuard & Role Cache', () => {
  let reflector: Reflector;
  let usersService: { findById: jest.Mock };
  let guard: RolesGuard;

  const createContext = (uid?: string): ExecutionContext =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: uid ? { uid } : undefined }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    clearAllRoleCache();
    reflector = { getAllAndOverride: jest.fn(() => ['admin']) } as unknown as Reflector;
    usersService = { findById: jest.fn() };
    guard = new RolesGuard(reflector, usersService as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    clearAllRoleCache();
  });

  it('caches role across repeated requests for the same user', async () => {
    usersService.findById.mockResolvedValue({ id: 'u1', role: 'admin' });

    await expect(guard.canActivate(createContext('u1'))).resolves.toBe(true);
    await expect(guard.canActivate(createContext('u1'))).resolves.toBe(true);

    expect(usersService.findById).toHaveBeenCalledTimes(1);
  });

  it('isolates cache entries across different user IDs', async () => {
    usersService.findById.mockImplementation(async (id: string) =>
      id === 'admin-1' ? { id, role: 'admin' } : { id, role: 'student' },
    );

    await expect(guard.canActivate(createContext('admin-1'))).resolves.toBe(true);
    await expect(guard.canActivate(createContext('student-1'))).rejects.toThrow(ForbiddenException);
    expect(usersService.findById).toHaveBeenCalledTimes(2);
  });

  it('deduplicates concurrent lookups for the same user', async () => {
    let resolveLookup!: (val: any) => void;
    usersService.findById.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLookup = resolve;
        }),
    );

    const p1 = guard.canActivate(createContext('u-concurrent'));
    const p2 = guard.canActivate(createContext('u-concurrent'));
    resolveLookup({ id: 'u-concurrent', role: 'admin' });

    await expect(Promise.all([p1, p2])).resolves.toEqual([true, true]);
    expect(usersService.findById).toHaveBeenCalledTimes(1);
  });

  it('re-fetches after cache invalidation and TTL expiration', async () => {
    usersService.findById.mockResolvedValue({ id: 'u1', role: 'admin' });
    await expect(guard.canActivate(createContext('u1'))).resolves.toBe(true);
    expect(usersService.findById).toHaveBeenCalledTimes(1);

    invalidateUserRoleCache('u1');
    usersService.findById.mockResolvedValue({ id: 'u1', role: 'student' });
    await expect(guard.canActivate(createContext('u1'))).rejects.toThrow(ForbiddenException);
    expect(usersService.findById).toHaveBeenCalledTimes(2);

    // Simulate TTL expiration
    invalidateUserRoleCache('u1');
    usersService.findById.mockResolvedValue({ id: 'u1', role: 'admin' });
    const baseNow = 2_000_000_000_000;
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(baseNow);
    await expect(guard.canActivate(createContext('u1'))).resolves.toBe(true);

    nowSpy.mockReturnValue(baseNow + 65_000); // > 60s later
    await expect(guard.canActivate(createContext('u1'))).resolves.toBe(true);
    expect(usersService.findById).toHaveBeenCalledTimes(4);
  });

  it('never grants access when user profile is missing or lookup fails', async () => {
    usersService.findById.mockResolvedValueOnce(null);
    await expect(guard.canActivate(createContext('missing'))).rejects.toThrow(ForbiddenException);

    usersService.findById.mockRejectedValueOnce(new Error('Firestore down'));
    await expect(guard.canActivate(createContext('missing'))).rejects.toThrow('Firestore down');
  });
});
