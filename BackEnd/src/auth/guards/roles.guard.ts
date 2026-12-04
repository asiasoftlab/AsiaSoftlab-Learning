import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UsersService } from '../../users/users.service';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { Request } from 'express';
import { getOrFetchUserRole } from '../role-cache';

export interface AuthenticatedRequest extends Request {
  user?: any;
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector, private usersService: UsersService) { }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;

    if (!user || !user.uid) {
      throw new ForbiddenException('User is not authenticated');
    }

    const userRole = await getOrFetchUserRole(user.uid, async () => {
      const userProfile = await this.usersService.findById(user.uid);
      return userProfile?.role ?? null;
    });

    if (!userRole) {
      throw new ForbiddenException('User profile not found');
    }

    const hasRole = requiredRoles.includes(userRole);
    if (!hasRole) {
      throw new ForbiddenException(`Require one of these roles: ${requiredRoles.join(', ')}`);
    }

    return true;
  }
}
