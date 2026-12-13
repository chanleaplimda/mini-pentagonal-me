import { SetMetadata } from '@nestjs/common';

export type Role = 'MINISTRY_OFFICER' | 'EVALUATOR' | 'EXECUTIVE';
export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
