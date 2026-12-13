import { Body, Controller, Post, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsString } from 'class-validator';

class LoginDto {
  @ApiProperty({ example: 'officer_m1@gov.kh' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'password123' })
  @IsString()
  password!: string;
}

const TEST_USERS = [
  {
    id: 1,
    email: 'officer_m1@gov.kh',
    password: 'password123',
    role: 'MINISTRY_OFFICER',
    ministry_id: 1,
  },
  {
    id: 2,
    email: 'officer_m2@gov.kh',
    password: 'password123',
    role: 'MINISTRY_OFFICER',
    ministry_id: 2,
  },
  {
    id: 3,
    email: 'evaluator@gov.kh',
    password: 'password123',
    role: 'EVALUATOR',
    ministry_id: null,
  },
];

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly jwt: JwtService) {}

  @Post('login')
  async login(@Body() dto: LoginDto) {
    if (process.env.NODE_ENV === 'production') {
      throw new UnauthorizedException('Mock login is disabled in production');
    }

    const user = TEST_USERS.find(
      (u) => u.email === dto.email && u.password === dto.password,
    );
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      ministry_id: user.ministry_id,
    };
    return {
      access_token: await this.jwt.signAsync(payload),
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        ministry_id: user.ministry_id,
      },
    };
  }
}
