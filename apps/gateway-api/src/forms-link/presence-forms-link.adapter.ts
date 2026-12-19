import { Inject, Injectable } from '@nestjs/common';
import { FormsService } from '@work/forms-api';
import type { CurrentUserDto } from '@work/platform-contract';
import type {
  PresenceFormsLinkCreateInput,
  PresenceFormsLinkPort,
  PresenceFormsLinkReadOptions,
  PresenceFormsLinkReadResult,
} from '@work/presence-api';

const FORMS_RECORD_VIEW_PERMISSION = 'forms:record:view';

@Injectable()
export class GatewayPresenceFormsLink implements PresenceFormsLinkPort {
  constructor(@Inject(FormsService) private readonly formsService: FormsService) {}

  async createStatusFormRecord(
    currentUser: CurrentUserDto,
    input: PresenceFormsLinkCreateInput,
    audit: { traceId?: string; ip?: string; userAgent?: string },
  ): Promise<{ recordId: string }> {
    const record = await this.formsService.createRecord(
      this.toActor(currentUser),
      currentUser,
      {
        slotKey: input.slotKey as `presence.status.${string}`,
        subjectType: 'employee',
        subjectId: currentUser.id,
        definitionRevision: input.definitionRevision,
        values: input.values,
      },
      audit,
    );
    return { recordId: record.id };
  }

  async getStatusFormRecords(
    currentUser: CurrentUserDto,
    recordIds: string[],
    options: PresenceFormsLinkReadOptions,
  ): Promise<PresenceFormsLinkReadResult> {
    // Only a missing forms:record:view permission means "base columns only".
    // The forms service still enforces the same gate; checking here before the
    // call keeps all other errors (including non-permission 404s from storage)
    // on the fail-closed path instead of swallowing them as an empty result.
    if (
      !currentUser.permissions.some(
        (permission) => permission.code === FORMS_RECORD_VIEW_PERMISSION,
      )
    ) {
      return { records: [], usedBytes: 0, budgetExceeded: false };
    }

    const result = await this.formsService.getViewableRecordsByIds(
      this.toActor(currentUser),
      currentUser,
      recordIds,
      { maxPayloadBytes: options.maxPayloadBytes },
    );

    const records = result.records
      .filter(
        (record) =>
          record.slotKey.startsWith('presence.status.') && record.subjectType === 'employee',
      )
      .map((record) => ({
        recordId: record.id,
        slotKey: record.slotKey,
        subjectId: record.subjectId,
        values: (record.values ?? []).map((value) => ({
          fieldKey: value.fieldKey,
          label: value.fieldLabelSnapshot,
          fieldType: value.fieldTypeSnapshot,
          value: value.value,
          displaySnapshot: value.displaySnapshot,
          sortOrder: value.sortOrderSnapshot,
        })),
      }));

    // Budget accounting stays conservative: the forms service bytes are passed
    // through unchanged even when non-presence records are filtered out.
    return {
      records,
      usedBytes: result.usedBytes,
      budgetExceeded: result.budgetExceeded,
    };
  }

  private toActor(currentUser: CurrentUserDto) {
    return {
      enterpriseId: currentUser.enterpriseId,
      userId: currentUser.id,
      account: currentUser.account,
      permissionCodes: currentUser.permissions.map((permission) => permission.code),
    };
  }
}
