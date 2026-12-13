import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { DbService } from '../../database/db.service';

@ApiTags('dashboard')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly db: DbService) {}

  @Get('summary')
  async getSummary() {
    const cacheKey = 'dashboard:summary';
    const cached = await this.db.redis.get(cacheKey);
    if (cached) {
      return { source: 'redis', data: JSON.parse(cached) };
    }

    const { rows } = await this.db.pool.query(`
      SELECT
        m.id AS ministry_id,
        m.name AS ministry_name,
        COUNT(r.id)::int AS total_reports,
        COUNT(r.id) FILTER (WHERE r.status = 'APPROVED')::int AS approved_reports,
        ROUND(AVG(r.actual), 2) AS avg_actual
      FROM ministries m
      LEFT JOIN kpi_reports r ON r.ministry_id = m.id
      GROUP BY m.id, m.name
      ORDER BY m.id ASC
    `);

    await this.db.redis.set(cacheKey, JSON.stringify(rows), 'EX', 60); // 60s TTL
    return { source: 'postgres', data: rows };
  }
}
