import { BadRequestException } from '@nestjs/common';
import { IsIn, IsOptional, IsString, Matches } from 'class-validator';
import {
  PRESENCE_EXPORT_BASE_COLUMNS,
  type PresenceExportColumn,
} from '@work/presence-contract';

const COLUMN_TOKEN_PATTERN = PRESENCE_EXPORT_BASE_COLUMNS.join('|');
const COLUMNS_PATTERN = new RegExp(`^(?:${COLUMN_TOKEN_PATTERN})(?:,(?:${COLUMN_TOKEN_PATTERN}))*$`);

export class PresenceBoardExportQueryDto {
  @IsString({ message: 'columns 必须是逗号分隔的导出列字符串' })
  @Matches(COLUMNS_PATTERN, { message: 'columns 含未知列、空列或格式错误' })
  columns!: string;

  @IsOptional()
  @IsIn(['true', 'false'], { message: 'includeFormFields 只能是 true 或 false' })
  includeFormFields?: 'true' | 'false';
}

/**
 * Parses the already-validated comma separated columns into the fixed output
 * order. Split/duplicate checks live here (not in a DTO property transform) so
 * the global ValidationPipe and the explicit DTO pipe see the same string.
 */
export function parsePresenceExportColumns(columns: string): PresenceExportColumn[] {
  if (typeof columns !== 'string' || columns.length === 0) {
    throw new BadRequestException('columns 不能为空');
  }
  const tokens = columns.split(',');
  const seen = new Set<string>();
  for (const token of tokens) {
    if (token.length === 0) {
      throw new BadRequestException('columns 不能包含空列');
    }
    if (!(PRESENCE_EXPORT_BASE_COLUMNS as readonly string[]).includes(token)) {
      throw new BadRequestException('columns 含未知的导出列');
    }
    if (seen.has(token)) {
      throw new BadRequestException('columns 不能包含重复列');
    }
    seen.add(token);
  }
  return PRESENCE_EXPORT_BASE_COLUMNS.filter((column) => seen.has(column));
}
