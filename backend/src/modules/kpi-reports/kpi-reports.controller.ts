import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtUser } from '../../common/types/jwt-user.interface';
import { UpdateReportDto } from './dto/update-report.dto';
import { KpiReportsService } from './kpi-reports.service';

@ApiTags('kpi-reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('kpi-reports')
export class KpiReportsController {
  constructor(private readonly service: KpiReportsService) {}

  @Get()
  @ApiQuery({ name: 'cursor', required: false, example: 0 })
  @ApiQuery({ name: 'limit', required: false, example: 25 })
  @ApiQuery({ name: 'ministryId', required: false, example: 5 })
  @ApiQuery({ name: 'period', required: false, example: '2026-Q1' })
  @ApiQuery({ name: 'status', required: false, example: 'SUBMITTED' })
  findAll(
    @Req() req: { user: JwtUser },
    @Query('cursor', new ParseIntPipe({ optional: true })) cursor?: number,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
    @Query('ministryId', new ParseIntPipe({ optional: true }))
    ministryId?: number,
    @Query('period') period?: string,
    @Query('status') status?: string,
  ) {
    return this.service.findAllCursor(
      {
        cursor: cursor ?? 0,
        limit: limit ?? 25,
        ministryId,
        period,
        status,
      },
      req.user,
    );
  }

  @Get('export')
  @ApiQuery({ name: 'ministryId', required: false, example: 1 })
  exportCsv(
    @Res() res: Response,
    @Req() req: { user: JwtUser },
    @Query('ministryId', new ParseIntPipe({ optional: true }))
    ministryId?: number,
  ) {
    return this.service.streamCsv(res, req.user, ministryId);
  }

  @Patch(':id')
  @Roles('MINISTRY_OFFICER', 'EVALUATOR')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateReportDto,
    @Req() req: { user: JwtUser },
  ) {
    return this.service.updateActual(id, dto, req.user);
  }

  @Post(':id/approve')
  @Roles('EVALUATOR')
  approve(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: JwtUser },
  ) {
    return this.service.approveReport(id, req.user);
  }
}
