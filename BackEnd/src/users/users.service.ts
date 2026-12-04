import { Injectable } from '@nestjs/common';
import { UsersRepository } from './users.repository';
import { CreateUserDto } from './dto/create-user.dto';
import { User } from './entities/user.entity';
import { invalidateUserRoleCache } from '../auth/role-cache';

@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  async create(createUserDto: CreateUserDto): Promise<User> {
    const user: User = {
      ...createUserDto,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    return this.usersRepository.create(user);
  }

  async findById(id: string): Promise<User | null> {
    return this.usersRepository.findById(id);
  }

  async findByDisplayName(displayName: string): Promise<User | null> {
    return this.usersRepository.findByDisplayName(displayName);
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findByEmail(email);
  }

  async findAll(): Promise<User[]> {
    return this.usersRepository.findAll();
  }

  async updateRole(id: string, role: string): Promise<void> {
    await this.usersRepository.updateRole(id, role);
    invalidateUserRoleCache(id);
  }

  async delete(id: string): Promise<void> {
    await this.usersRepository.delete(id);
    invalidateUserRoleCache(id);
  }
}
