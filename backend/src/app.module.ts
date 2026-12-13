import {
  Controller,
  Get,
  Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { DbService } from './database/db.service';
import { AuthController } from './modules/auth/auth.controller';
import { KpiReportsController } from './modules/kpi-reports/kpi-reports.controller';
import { KpiReportsService } from './modules/kpi-reports/kpi-reports.service';
import { DashboardController } from './modules/dashboard/dashboard.controller';
@Controller('health')
class HealthController {
  constructor(private readonly db: DbService) {}
  @Get()
  async check() {
    try {
      await this.db.pool.query('SELECT 1');
      await this.db.redis.ping();
      return { status: 'ok', db: 'up', redis: 'up' };
    } catch {
      throw new ServiceUnavailableException('Database or Redis unavailable');
    }
  }
}

@Module({
  imports: [
    JwtModule.register({
      global: true,
      secret: (() => {
        const secret = process.env.JWT_SECRET;
        if (!secret && process.env.NODE_ENV === 'production') {
          throw new Error('JWT_SECRET must be set in production');
        }
        return secret || 'dev-pentagonal-secret';
      })(),
      signOptions: { expiresIn: '15m' },
    }),
  ],
  controllers: [
    HealthController,
    AuthController,
    KpiReportsController,
    DashboardController,
  ],
  providers: [DbService, KpiReportsService],
})
export class AppModule {}
