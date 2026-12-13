import { Role } from '../decorators/roles.decorator';

export interface JwtUser {
  sub: number;
  email: string;
  role: Role;
  ministry_id: number | null;
}
