import { NotFoundException } from '@nestjs/common';
import type { FormsService } from '@work/forms-api';
import type { CurrentUserDto } from '@work/platform-contract';
import { describe, expect, it, vi } from 'vitest';
import { GatewayPresenceFormsLink } from './presence-forms-link.adapter';

function currentUser(): CurrentUserDto {
  return {
    id: 'user-001',
    account: 'alice',
    employeeNo: 'E001',
    name: 'Alice',
    enterpriseId: 'enterprise-001',
    departmentId: 'department-001',
    departmentName: '运营',
    roles: ['manager'],
    permissions: [
      { code: 'presence:board:view', name: '查看在位看板', moduleName: 'presence' },
      { code: 'forms:record:view', name: '查看填报记录', moduleName: 'forms' },
    ],
    dataScopes: {
      profile: ['self'],
      presence: ['department'],
      report: ['self'],
    },
    mustChangePassword: false,
  };
}

function formsRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 'record-001',
    enterpriseId: 'enterprise-001',
    definitionId: 'definition-001',
    slotKey: 'presence.status.business_trip',
    definitionRevision: 1,
    subjectType: 'employee',
    subjectId: 'user-001',
    submittedBy: 'user-001',
    createdAt: '2026-12-19T01:00:00.000Z',
    updatedAt: '2026-12-19T01:00:00.000Z',
    values: [
      {
        id: 'value-001',
        enterpriseId: 'enterprise-001',
        recordId: 'record-001',
        fieldKey: 'destination',
        fieldLabelSnapshot: '目的地',
        fieldTypeSnapshot: 'text',
        value: '上海',
        displaySnapshot: { label: '上海' },
        sortOrderSnapshot: 2,
      },
    ],
    ...overrides,
  };
}

function createAdapter(result: unknown, error?: unknown) {
  const getViewableRecordsByIds = vi.fn(async () => {
    if (error !== undefined) {
      throw error;
    }
    return result;
  });
  const createRecord = vi.fn(async () => ({ id: 'created-record' }));
  const formsService = { getViewableRecordsByIds, createRecord } as unknown as FormsService;
  return { adapter: new GatewayPresenceFormsLink(formsService), getViewableRecordsByIds, createRecord };
}

describe('GatewayPresenceFormsLink', () => {
  it('builds the actor from the real current user when creating a status form record', async () => {
    const { adapter, createRecord } = createAdapter({});
    const audit = { traceId: 'trace-1', ip: '127.0.0.1', userAgent: 'vitest' };

    await expect(
      adapter.createStatusFormRecord(
        currentUser(),
        {
          slotKey: 'presence.status.business_trip',
          definitionRevision: 3,
          values: [{ fieldKey: 'destination', value: '上海' }],
        },
        audit,
      ),
    ).resolves.toEqual({ recordId: 'created-record' });

    expect(createRecord).toHaveBeenCalledWith(
      {
        enterpriseId: 'enterprise-001',
        userId: 'user-001',
        account: 'alice',
        permissionCodes: ['presence:board:view', 'forms:record:view'],
      },
      currentUser(),
      {
        slotKey: 'presence.status.business_trip',
        subjectType: 'employee',
        subjectId: 'user-001',
        definitionRevision: 3,
        values: [{ fieldKey: 'destination', value: '上海' }],
      },
      audit,
    );
  });

  it('maps only presence employee records into the narrow port DTO and passes budget results through', async () => {
    const { adapter, getViewableRecordsByIds } = createAdapter({
      records: [
        formsRecord(),
        formsRecord({
          id: 'record-profile',
          slotKey: 'profile.employee',
          subjectId: 'user-002',
          values: [
            {
              id: 'value-profile',
              enterpriseId: 'enterprise-001',
              recordId: 'record-profile',
              fieldKey: 'nickname',
              fieldLabelSnapshot: '昵称',
              fieldTypeSnapshot: 'text',
              value: 'SECRET_PROFILE',
              sortOrderSnapshot: 1,
            },
          ],
        }),
        formsRecord({
          id: 'record-department',
          slotKey: 'presence.status.business_trip',
          subjectType: 'department',
          subjectId: 'department-001',
          values: [],
        }),
      ],
      usedBytes: 4321,
      budgetExceeded: true,
    });

    const result = await adapter.getStatusFormRecords(currentUser(), ['record-001', 'x'], {
      maxPayloadBytes: 4096,
    });

    expect(getViewableRecordsByIds).toHaveBeenCalledWith(
      {
        enterpriseId: 'enterprise-001',
        userId: 'user-001',
        account: 'alice',
        permissionCodes: ['presence:board:view', 'forms:record:view'],
      },
      currentUser(),
      ['record-001', 'x'],
      { maxPayloadBytes: 4096 },
    );
    expect(result).toEqual({
      records: [
        {
          recordId: 'record-001',
          slotKey: 'presence.status.business_trip',
          subjectId: 'user-001',
          values: [
            {
              fieldKey: 'destination',
              label: '目的地',
              fieldType: 'text',
              value: '上海',
              displaySnapshot: { label: '上海' },
              sortOrder: 2,
            },
          ],
        },
      ],
      usedBytes: 4321,
      budgetExceeded: true,
    });
    expect(JSON.stringify(result)).not.toContain('SECRET_PROFILE');
  });

  it('keeps budget results even when every returned record is filtered out', async () => {
    const { adapter } = createAdapter({
      records: [formsRecord({ slotKey: 'profile.employee', subjectId: 'user-002' })],
      usedBytes: 123,
      budgetExceeded: true,
    });

    await expect(
      adapter.getStatusFormRecords(currentUser(), ['record-001'], { maxPayloadBytes: 456 }),
    ).resolves.toEqual({ records: [], usedBytes: 123, budgetExceeded: true });
  });

  it('returns an empty result without calling forms when currentUser lacks forms:record:view', async () => {
    const { adapter, getViewableRecordsByIds } = createAdapter(undefined);
    const boardOnly = {
      ...currentUser(),
      permissions: [{ code: 'presence:board:view', name: '查看在位看板', moduleName: 'presence' }],
    };

    await expect(
      adapter.getStatusFormRecords(boardOnly, ['record-001'], { maxPayloadBytes: 100 }),
    ).resolves.toEqual({ records: [], usedBytes: 0, budgetExceeded: false });
    expect(getViewableRecordsByIds).not.toHaveBeenCalled();
  });

  it('propagates a NotFoundException for a permissioned currentUser instead of swallowing it', async () => {
    const notFound = new NotFoundException('表单记录不存在');
    const { adapter } = createAdapter(undefined, notFound);

    await expect(
      adapter.getStatusFormRecords(currentUser(), ['record-001'], { maxPayloadBytes: 100 }),
    ).rejects.toBe(notFound);
  });

  it('propagates non-404 forms failures unchanged', async () => {
    const failure = new Error('database unavailable');
    const { adapter } = createAdapter(undefined, failure);

    await expect(
      adapter.getStatusFormRecords(currentUser(), ['record-001'], { maxPayloadBytes: 100 }),
    ).rejects.toBe(failure);
  });
});
