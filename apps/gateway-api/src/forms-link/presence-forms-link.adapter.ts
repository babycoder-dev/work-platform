import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { FormsService } from '@work/forms-api';
import type { CurrentUserDto } from '@work/platform-contract';
import type {
  PresenceFormsLinkCreateInput,
  PresenceFormsLinkPort,
  PresenceFormsLinkReadOptions,
  PresenceFormsLinkReadResult,
} from '@work/presence-api';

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
    let result: Awaited<ReturnType<FormsService['getViewableRecordsByIds']>>;
    try {
      result = await this.formsService.getViewableRecordsByIds(
        this.toActor(currentUser),
        currentUser,
        recordIds,
        { maxPayloadBytes: options.maxPayloadBytes },
      );
    } catch (error) {
      if (error instanceof NotFoundException) {
        // Without forms:record:view the caller still gets the base export only.
        return { records: [], usedBytes: 0, budgetExceeded: false };
      }
      throw error;
    }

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
