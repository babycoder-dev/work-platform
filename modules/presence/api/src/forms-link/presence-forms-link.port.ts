import type { CurrentUserDto } from '@work/platform-contract';

export const PRESENCE_FORMS_LINK = Symbol('PRESENCE_FORMS_LINK');

export interface PresenceFormsLinkCreateInput {
  slotKey: string;
  definitionRevision: number;
  values: Array<{ fieldKey: string; value: unknown }>;
}

export interface PresenceFormsLinkValueView {
  fieldKey: string;
  label: string;
  fieldType: string;
  value: unknown;
  displaySnapshot?: unknown;
  sortOrder: number;
}

export interface PresenceFormsLinkRecordView {
  recordId: string;
  slotKey: string;
  subjectId: string;
  values: PresenceFormsLinkValueView[];
}

export interface PresenceFormsLinkReadOptions {
  /** Remaining payload budget (UTF-8 bytes) after the presence base rows were counted. */
  maxPayloadBytes: number;
}

export interface PresenceFormsLinkReadResult {
  records: PresenceFormsLinkRecordView[];
  /** Total UTF-8 bytes of the stored values JSON of the returned records. */
  usedBytes: number;
  /** true = the budget ran out while reading; the partial records must not be exported. */
  budgetExceeded: boolean;
}

export interface PresenceFormsLinkPort {
  createStatusFormRecord(
    currentUser: CurrentUserDto,
    input: PresenceFormsLinkCreateInput,
    audit: { traceId?: string; ip?: string; userAgent?: string },
  ): Promise<{ recordId: string }>;
  getStatusFormRecords(
    currentUser: CurrentUserDto,
    recordIds: string[],
    options: PresenceFormsLinkReadOptions,
  ): Promise<PresenceFormsLinkReadResult>;
}
