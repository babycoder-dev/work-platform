import type { HttpClient, HttpDownloadResult } from '@work/http-client';
import {
  PRESENCE_EXPORT_XLSX_MIME,
  type CreatePresenceStatusRecordInput,
  type CreatePresenceStatusTypeInput,
  type PresenceBoardEntryDto,
  type PresenceExportColumn,
  type PresenceStatusRecordDto,
  type PresenceStatusTypeDto,
  type UpdatePresenceStatusTypeInput,
} from '@work/presence-contract';

export interface PresenceBoardExportRequest {
  columns: PresenceExportColumn[];
  includeFormFields: boolean;
}

export interface PresenceApiClient {
  getBoard(): Promise<PresenceBoardEntryDto[]>;
  exportBoard(input: PresenceBoardExportRequest): Promise<HttpDownloadResult>;
  listMyRecords(): Promise<PresenceStatusRecordDto[]>;
  createRecord(input: CreatePresenceStatusRecordInput): Promise<PresenceStatusRecordDto>;
  cancelRecord(id: string): Promise<PresenceStatusRecordDto>;
  listStatusTypes(): Promise<PresenceStatusTypeDto[]>;
  listAllStatusTypes(): Promise<PresenceStatusTypeDto[]>;
  createStatusType(input: CreatePresenceStatusTypeInput): Promise<PresenceStatusTypeDto>;
  updateStatusType(id: string, input: UpdatePresenceStatusTypeInput): Promise<PresenceStatusTypeDto>;
  setDefaultStatusType(id: string): Promise<PresenceStatusTypeDto>;
  archiveStatusType(id: string): Promise<PresenceStatusTypeDto>;
  restoreStatusType(id: string): Promise<PresenceStatusTypeDto>;
}

export function createPresenceApiClient(http: HttpClient): PresenceApiClient {
  return {
    async getBoard() {
      const response = await http.get<{ items: PresenceBoardEntryDto[] }>('board');
      return response.items;
    },
    async exportBoard(input) {
      const result = await http.download('board/export', {
        query: {
          columns: input.columns.join(','),
          includeFormFields: input.includeFormFields ? 'true' : 'false',
        },
        headers: { Accept: PRESENCE_EXPORT_XLSX_MIME },
      });
      if (result.contentType !== PRESENCE_EXPORT_XLSX_MIME) {
        throw new Error('导出响应不是有效的 Excel 文件');
      }
      return result;
    },
    async listMyRecords() {
      const response = await http.get<{ items: PresenceStatusRecordDto[] }>('status-records/mine');
      return response.items;
    },
    createRecord(input) {
      return http.post<PresenceStatusRecordDto, CreatePresenceStatusRecordInput>('status-records', input);
    },
    cancelRecord(id) {
      return http.delete<PresenceStatusRecordDto>(`status-records/${encodeURIComponent(id)}`);
    },
    listStatusTypes() {
      return http.get<PresenceStatusTypeDto[]>('status-types');
    },
    listAllStatusTypes() {
      return http.get<PresenceStatusTypeDto[]>('status-types/all');
    },
    createStatusType(input) {
      return http.post<PresenceStatusTypeDto, CreatePresenceStatusTypeInput>('status-types', input);
    },
    updateStatusType(id, input) {
      return http.patch<PresenceStatusTypeDto, UpdatePresenceStatusTypeInput>(
        `status-types/${encodeURIComponent(id)}`,
        input,
      );
    },
    setDefaultStatusType(id) {
      return http.post<PresenceStatusTypeDto>(
        `status-types/${encodeURIComponent(id)}/default`,
      );
    },
    archiveStatusType(id) {
      return http.post<PresenceStatusTypeDto>(
        `status-types/${encodeURIComponent(id)}/archive`,
      );
    },
    restoreStatusType(id) {
      return http.post<PresenceStatusTypeDto>(
        `status-types/${encodeURIComponent(id)}/restore`,
      );
    },
  };
}
