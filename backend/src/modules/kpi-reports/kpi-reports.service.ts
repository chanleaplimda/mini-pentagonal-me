import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Response } from 'express';
import { DbService } from '../../database/db.service';
import { JwtUser } from '../../common/types/jwt-user.interface';
import { UpdateReportDto } from './dto/update-report.dto';

@Injectable()
export class KpiReportsService {
  constructor(private readonly db: DbService) {}

  // 1. Cursor (Keyset) Pagination — stays <2ms even at row 200,000
  async findAllCursor(
    params: {
      cursor?: number;
      limit?: number;
      ministryId?: number;
      period?: string;
      status?: string;
    },
    user: JwtUser,
  ) {
    const cursor = Math.max(0, params.cursor ?? 0);
    const limit = Math.max(1, Math.min(params.limit ?? 25, 100)); // Enforce strict page size bounds
    const scopedMinistryId =
      user.role === 'MINISTRY_OFFICER'
        ? (user.ministry_id ?? undefined)
        : params.ministryId;
    const values: any[] = [cursor];
    const where: string[] = ['id > $1'];

    if (scopedMinistryId !== undefined) {
      values.push(scopedMinistryId);
      where.push(`ministry_id = $${values.length}`);
    }
    if (params.period) {
      values.push(params.period);
      where.push(`period = $${values.length}`);
    }
    if (params.status) {
      values.push(params.status);
      where.push(`status = $${values.length}`);
    }

    values.push(limit);
    const sql = `
      SELECT id, ministry_id, kpi_id, period, target, actual, status
      FROM kpi_reports
      WHERE ${where.join(' AND ')}
      ORDER BY id ASC
      LIMIT $${values.length}
    `;

    const { rows } = await this.db.pool.query(sql, values);
    const nextCursor = rows.length === limit ? rows[rows.length - 1].id : null;
    return { data: rows, nextCursor };
  }

  // 2. Existing IDOR-protected update
  async updateActual(id: number, dto: UpdateReportDto, user: JwtUser) {
    const { rows } = await this.db.pool.query(
      'SELECT id, ministry_id, actual, status FROM kpi_reports WHERE id = $1',
      [id],
    );
    const report = rows[0];
    if (!report) throw new NotFoundException('KPI report not found');

    if (report.status === 'APPROVED') {
      throw new ForbiddenException('Cannot edit an approved KPI report');
    }

    if (
      user.role === 'MINISTRY_OFFICER' &&
      report.ministry_id !== user.ministry_id
    ) {
      throw new ForbiddenException(
        'IDOR blocked: You can only edit your own ministry reports',
      );
    }

    const updated = await this.db.pool.query(
      'UPDATE kpi_reports SET actual = $1 WHERE id = $2 RETURNING *',
      [dto.actual, id],
    );
    return updated.rows[0];
  }

  // 3. ACID Transaction: Approve Report + Write JSONB Audit Log + Invalidate Redis
  async approveReport(id: number, user: JwtUser) {
    const client = await this.db.pool.connect();
    let newReport: any;
    try {
      await client.query('BEGIN');

      // Lock row for update so two evaluators can't approve simultaneously
      const { rows } = await client.query(
        'SELECT * FROM kpi_reports WHERE id = $1 FOR UPDATE',
        [id],
      );
      const oldReport = rows[0];
      if (!oldReport) throw new NotFoundException('KPI report not found');
      if (oldReport.status === 'APPROVED') {
        throw new BadRequestException('Report is already APPROVED');
      }

      const updated = await client.query(
        `UPDATE kpi_reports SET status = 'APPROVED' WHERE id = $1 RETURNING *`,
        [id],
      );
      newReport = updated.rows[0];

      // Write immutable audit trail in the SAME transaction
      await client.query(
        `INSERT INTO audit_logs (user_id, action, entity, entity_id, old_value, new_value)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          user.sub,
          'APPROVE_KPI_REPORT',
          'kpi_reports',
          id,
          JSON.stringify(oldReport),
          JSON.stringify(newReport),
        ],
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    // Invalidate dashboard cache outside the DB transaction so Redis errors don't trigger ROLLBACK
    try {
      await this.db.redis.del('dashboard:summary');
    } catch {
      // Cache expires via 60s TTL even if Redis delete fails
    }

    return newReport;
  }

  // 4. Streaming CSV Export — streams in 2,000-row chunks without blowing up RAM
  async streamCsv(res: Response, user: JwtUser, ministryId?: number) {
    const scopedMinistryId =
      user.role === 'MINISTRY_OFFICER'
        ? (user.ministry_id ?? undefined)
        : ministryId;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="kpi-reports.csv"',
    );
    res.write('id,ministry_id,kpi_id,period,target,actual,status\n');

    let lastId = 0;
    const batchSize = 2000;
    const escapeCsv = (val: unknown) => {
      const str = val === null || val === undefined ? '' : String(val);
      return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };

    while (!res.closed) {
      const sql =
        scopedMinistryId !== undefined
          ? `SELECT id, ministry_id, kpi_id, period, target, actual, status
           FROM kpi_reports WHERE id > $1 AND ministry_id = $2
           ORDER BY id ASC LIMIT $3`
          : `SELECT id, ministry_id, kpi_id, period, target, actual, status
           FROM kpi_reports WHERE id > $1
           ORDER BY id ASC LIMIT $2`;

      const values =
        scopedMinistryId !== undefined
          ? [lastId, scopedMinistryId, batchSize]
          : [lastId, batchSize];
      const { rows } = await this.db.pool.query(sql, values);
      if (rows.length === 0) break;

      const chunk =
        rows
          .map((r) =>
            [
              r.id,
              r.ministry_id,
              r.kpi_id,
              r.period,
              r.target,
              r.actual,
              r.status,
            ]
              .map(escapeCsv)
              .join(','),
          )
          .join('\n') + '\n';

      if (!res.write(chunk)) {
        await new Promise((resolve) => res.once('drain', resolve)); // Backpressure handling
      }
      lastId = rows[rows.length - 1].id;
    }
    res.end();
  }
}
