import { Controller, Get, Inject, Query, Req, Res, StreamableFile } from '@nestjs/common';
import {
  buildAuthAuditContext,
  dtoValidationPipe,
  RequirePermissions,
  type RequestWithAuth,
} from '@work/nest-common';
import type { CurrentUserDto } from '@work/platform-contract';
import {
  PRESENCE_EXPORT_XLSX_MIME,
  presencePermissions,
  type PresenceBoardExportOptions,
} from '@work/presence-contract';
import {
  parsePresenceExportColumns,
  PresenceBoardExportQueryDto,
} from './presence-board-export.dto';
import { PresenceStatusService } from './presence-status.service';

interface ExportResponseHeaders {
  setHeader(name: string, value: string): void;
}

@Controller('presence/board')
export class PresenceBoardController {
  constructor(@Inject(PresenceStatusService) private readonly presenceStatusService: PresenceStatusService) {}

  @Get()
  @RequirePermissions(presencePermissions.boardView)
  getBoard(@Req() request: RequestWithAuth) {
    return this.presenceStatusService.getBoard(request.currentUser as CurrentUserDto);
  }

  @Get('export')
  @RequirePermissions(presencePermissions.boardView)
  async exportBoard(
    @Req() request: RequestWithAuth,
    @Query(dtoValidationPipe(PresenceBoardExportQueryDto)) query: PresenceBoardExportQueryDto,
    @Res({ passthrough: true }) response: ExportResponseHeaders,
  ): Promise<StreamableFile> {
    const options: PresenceBoardExportOptions = {
      columns: parsePresenceExportColumns(query.columns),
      includeFormFields: query.includeFormFields === 'true',
    };
    const { buffer } = await this.presenceStatusService.exportBoard(
      request.currentUser as CurrentUserDto,
      options,
      buildAuthAuditContext(request),
    );

    const date = new Date().toISOString().slice(0, 10);
    const asciiFilename = `presence-board-${date}.xlsx`;
    const utf8Filename = `在位看板-${date}.xlsx`;
    response.setHeader('Content-Type', PRESENCE_EXPORT_XLSX_MIME);
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(utf8Filename)}`,
    );
    response.setHeader('Content-Length', String(Buffer.byteLength(buffer)));
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(buffer);
  }
}
