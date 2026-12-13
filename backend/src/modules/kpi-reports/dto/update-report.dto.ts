import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, Max, Min } from 'class-validator';

// Notice: `status` and `ministry_id` are NOT allowed here -> blocks Mass Assignment
export class UpdateReportDto {
  @ApiProperty({ example: 88.5 })
  @IsNumber()
  @Min(0)
  @Max(1000)
  actual!: number;
}
