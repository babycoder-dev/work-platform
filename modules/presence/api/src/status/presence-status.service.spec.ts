import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import type { EventBus } from '@work/event-bus';
import { ApiError } from '@work/errors';
import type {
  CurrentUserDto,
  PlatformAuditPort,
  EmployeeLookupDto,
  PlatformEmployeeLookupPort,
  PlatformScopePort,
} from '@work/platform-contract';
import type {
  PresenceBoardExportOptions,
  PresenceStatusRecordDto,
} from '@work/presence-contract';
import {
  PRESENCE_EXPORT_BASE_COLUMNS,
  PRESENCE_EXPORT_MAX_PAYLOAD_BYTES,
  PRESENCE_EXPORT_MAX_ROWS,
  presenceEvents,
  presencePermissions,
} from '@work/presence-contract';
import { strFromU8, unzipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PresenceRepository } from '../db/presence.repository';
import type {
  PresenceFormsLinkPort,
  PresenceFormsLinkRecordView,
  PresenceFormsLinkValueView,
} from '../forms-link/presence-forms-link.port';
import { measureBasePayloadBytes } from './presence-board-export.workbook';
import { PresenceStatusService } from './presence-status.service';

describe('PresenceStatusService', () => {
  let repository: MockPresenceRepository;
  let scopeService: MockPlatformScopePort;
  let employeeLookup: MockPlatformEmployeeLookupPort;
  let auditService: MockPlatformAuditPort;
  let eventBus: MockEventBus;
  let formsLink: PresenceFormsLinkPort;
  let service: PresenceStatusService;

  beforeEach(() => {
    repository = createRepositoryMock();
    scopeService = {
      resolveScope: vi.fn(),
      matchesScope: vi.fn(),
    };
    employeeLookup = {
      listEmployeesByIds: vi.fn(async (_enterpriseId, ids) =>
        ids.map((id: string) => ({
          id,
          employeeNo: 'E002',
          name: 'Bob',
          departmentId: 'department-002',
          departmentName: 'Product',
        })),
      ),
      listEmployeesByScope: vi.fn().mockResolvedValue([]),
    };
    auditService = {
      record: vi.fn(),
    };
    eventBus = {
      publish: vi.fn(async (event) => ({
        ...event,
        id: 'event-001',
        occurredAt: '2026-05-25T00:00:00.000Z',
      })),
      subscribe: vi.fn(),
    };
    formsLink = {
      createStatusFormRecord: vi.fn().mockResolvedValue({ recordId: 'form-record-001' }),
      getStatusFormRecords: vi.fn().mockResolvedValue({
        records: [],
        usedBytes: 0,
        budgetExceeded: false,
      }),
    };
    service = new PresenceStatusService(
      repository,
      scopeService,
      employeeLookup,
      auditService,
      eventBus,
      formsLink,
    );
  });

  it('creates a record and emits audit plus event', async () => {
    const record = createRecord();
    repository.findOverlappingRecord.mockResolvedValue(undefined);
    repository.createRecord.mockResolvedValue(record);

    await expect(
      service.createRecord(currentUser(), createInput(), {
        traceId: 'trace-create',
        ip: '203.0.113.10',
        userAgent: 'vitest-agent',
      }),
    ).resolves.toBe(record);

    expect(repository.createRecord).toHaveBeenCalledWith(createInput(), {
      enterpriseId: 'enterprise-001',
      userId: 'user-001',
      employeeNo: 'E001',
      userName: 'Alice',
      departmentId: 'department-001',
      departmentName: 'Operations',
    });
    expect(auditService.record).toHaveBeenCalledWith({
      actorUserId: 'user-001',
      actorAccount: 'alice',
      action: 'presence.status.create',
      resourceType: 'presence.status_record',
      resourceId: 'record-001',
      traceId: 'trace-create',
      ip: '203.0.113.10',
      userAgent: 'vitest-agent',
      result: 'success',
      metadata: {
        targetUserId: 'user-001',
        status: 'business_trip',
        startAt: '2026-05-25T01:00:00.000Z',
        endAt: '2026-05-25T09:00:00.000Z',
      },
    });
    expect(eventBus.publish).toHaveBeenCalledWith({
      type: presenceEvents.statusChanged,
      source: 'presence.api',
      traceId: 'trace-create',
      payload: {
        recordId: 'record-001',
        enterpriseId: 'enterprise-001',
        userId: 'user-001',
        status: 'business_trip',
        statusLabel: '出差',
        startAt: '2026-05-25T01:00:00.000Z',
        endAt: '2026-05-25T09:00:00.000Z',
        changedBy: 'user-001',
        changeKind: 'created',
      },
    });
  });

  it('rejects unknown, archived, and default status keys before overlap lookup', async () => {
    repository.findStatusTypeByKey.mockResolvedValueOnce(undefined);
    await expect(service.createRecord(currentUser(), createInput(), {})).rejects.toBeInstanceOf(
      BadRequestException,
    );

    repository.findStatusTypeByKey.mockResolvedValueOnce({
      ...(await createRepositoryMock().findStatusTypeByKey('', 'leave')),
      status: 'archived',
      isDefault: false,
    });
    await expect(service.createRecord(currentUser(), createInput(), {})).rejects.toBeInstanceOf(
      BadRequestException,
    );

    repository.findStatusTypeByKey.mockResolvedValueOnce({
      ...(await createRepositoryMock().findStatusTypeByKey('', 'working')),
      key: 'working',
      label: '在岗',
      status: 'active',
      isDefault: true,
    });
    await expect(
      service.createRecord(currentUser(), { ...createInput(), status: 'working' }, {}),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(repository.findOverlappingRecord).not.toHaveBeenCalled();
  });

  it('passes the current dictionary default key to overlap detection', async () => {
    repository.listStatusTypes.mockResolvedValue([
      {
        ...(await createRepositoryMock().findStatusTypeByKey('', 'vip_visit')),
        key: 'vip_visit',
        label: '贵宾接待',
        isDefault: true,
      },
    ]);
    repository.createRecord.mockResolvedValue(createRecord());

    await service.createRecord(currentUser(), createInput(), {});

    expect(repository.findOverlappingRecord).toHaveBeenCalledWith(
      expect.objectContaining({ exemptStatusKey: 'vip_visit' }),
    );
  });

  it('rejects overlapping create without audit or event', async () => {
    repository.findOverlappingRecord.mockResolvedValue(createRecord());

    await expect(service.createRecord(currentUser(), createInput(), {})).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(repository.createRecord).not.toHaveBeenCalled();
    expect(auditService.record).not.toHaveBeenCalled();
    expect(eventBus.publish).not.toHaveBeenCalled();
  });

  it('creates a forms append record before persisting presence and links its record id', async () => {
    repository.createRecord.mockImplementation(async (_input, _actor, options) =>
      createRecord({ formRecordId: options?.formRecordId }),
    );
    const input = {
      ...createInput(),
      form: {
        definitionRevision: 2,
        values: [{ fieldKey: 'destination', value: '上海' }],
      },
    };

    await expect(
      service.createRecord(currentUser(), input, { traceId: 'trace-form' }),
    ).resolves.toEqual(expect.objectContaining({ formRecordId: 'form-record-001' }));

    expect(formsLink.createStatusFormRecord).toHaveBeenCalledWith(
      currentUser(),
      {
        slotKey: 'presence.status.business_trip',
        definitionRevision: 2,
        values: [{ fieldKey: 'destination', value: '上海' }],
      },
      { traceId: 'trace-form', ip: undefined, userAgent: undefined },
    );
    expect(repository.createRecord).toHaveBeenCalledWith(input, expect.any(Object), {
      formRecordId: 'form-record-001',
    });
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({ formRecordId: 'form-record-001' }),
      }),
    );
  });

  it('rejects invalid time ranges before creating a forms record', async () => {
    await expect(
      service.createRecord(
        currentUser(),
        {
          ...createInput(),
          endAt: createInput().startAt,
          form: { definitionRevision: 1, values: [{ fieldKey: 'destination', value: '上海' }] },
        },
        {},
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(formsLink.createStatusFormRecord).not.toHaveBeenCalled();
    expect(repository.ensurePresetStatusTypes).not.toHaveBeenCalled();
    expect(repository.createRecord).not.toHaveBeenCalled();
  });

  it('does not persist presence when forms rejects and preserves the original error', async () => {
    const conflict = new ConflictException('表单定义版本已变化');
    vi.mocked(formsLink.createStatusFormRecord).mockRejectedValue(conflict);

    await expect(
      service.createRecord(
        currentUser(),
        {
          ...createInput(),
          form: { definitionRevision: 1, values: [] },
        },
        {},
      ),
    ).rejects.toBe(conflict);
    expect(repository.createRecord).not.toHaveBeenCalled();
  });

  it('rejects malformed forms input and missing host wiring before persistence', async () => {
    await expect(
      service.createRecord(
        currentUser(),
        {
          ...createInput(),
          form: { definitionRevision: Number.NaN, values: [] },
        },
        {},
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    service = new PresenceStatusService(
      repository,
      scopeService,
      employeeLookup,
      auditService,
      eventBus,
      undefined,
    );
    await expect(
      service.createRecord(
        currentUser(),
        {
          ...createInput(),
          form: { definitionRevision: 1, values: [] },
        },
        {},
      ),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(repository.createRecord).not.toHaveBeenCalled();
  });

  it('rejects create when current user has no department', async () => {
    await expect(
      service.createRecord(
        {
          ...currentUser(),
          departmentId: undefined,
        },
        createInput(),
        {},
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('cancels own record and emits audit plus event', async () => {
    const record = createRecord();
    const cancelled = { ...record, cancelledAt: '2026-05-25T02:00:00.000Z' };
    repository.listUserRecords.mockResolvedValue([record]);
    repository.cancelRecord.mockResolvedValue(cancelled);

    await expect(
      service.cancelRecord(currentUser(), record.id, { traceId: 'trace-cancel' }),
    ).resolves.toBe(cancelled);

    expect(auditService.record).toHaveBeenCalledWith({
      actorUserId: 'user-001',
      actorAccount: 'alice',
      action: 'presence.status.cancel',
      resourceType: 'presence.status_record',
      resourceId: 'record-001',
      traceId: 'trace-cancel',
      ip: undefined,
      userAgent: undefined,
      result: 'success',
      metadata: {
        targetUserId: 'user-001',
        status: 'business_trip',
        startAt: '2026-05-25T01:00:00.000Z',
        endAt: '2026-05-25T09:00:00.000Z',
      },
    });
    expect(eventBus.publish).toHaveBeenCalledWith({
      type: 'presence.status.changed',
      source: 'presence.api',
      traceId: 'trace-cancel',
      payload: {
        recordId: 'record-001',
        enterpriseId: 'enterprise-001',
        userId: 'user-001',
        status: 'business_trip',
        statusLabel: '出差',
        startAt: '2026-05-25T01:00:00.000Z',
        endAt: '2026-05-25T09:00:00.000Z',
        changedBy: 'user-001',
        changeKind: 'cancelled',
      },
    });
  });

  it('rejects cancel for another user without manage permission', async () => {
    repository.listUserRecords.mockResolvedValue([]);

    await expect(service.cancelRecord(currentUser(), 'other-record', {})).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('allows manager to cancel another user record', async () => {
    const cancelled = {
      ...createRecord({ userId: 'user-002' }),
      cancelledAt: '2026-05-25T02:00:00.000Z',
    };
    repository.listUserRecords.mockResolvedValue([]);
    repository.cancelRecord.mockResolvedValue(cancelled);

    await expect(
      service.cancelRecord(
        {
          ...currentUser(),
          permissions: [
            { code: presencePermissions.statusManage, name: 'manage', moduleName: 'presence' },
          ],
        },
        cancelled.id,
        {},
      ),
    ).resolves.toBe(cancelled);
  });

  it('returns not found when cancel target is missing or already cancelled', async () => {
    const record = createRecord();
    repository.listUserRecords.mockResolvedValue([record]);
    repository.cancelRecord.mockResolvedValue(undefined);

    await expect(service.cancelRecord(currentUser(), record.id, {})).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('returns roster rows with default status when employees have no active records', async () => {
    const roster = [
      employee({ id: 'user-001', employeeNo: 'E001', name: 'Alice' }),
      employee({ id: 'user-002', employeeNo: 'E002', name: 'Bob' }),
      employee({ id: 'user-003', employeeNo: 'E003', name: 'Carol' }),
    ];
    employeeLookup.listEmployeesByScope.mockResolvedValue(roster);
    repository.listStatusTypes.mockResolvedValue(statusTypes());
    repository.listActiveRecords.mockResolvedValue([
      createRecord({ userId: 'user-002', employeeNo: 'E002', userName: 'Bob' }),
    ]);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'company',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentIds: [],
      degradedFromCustom: false,
    });

    await expect(service.getBoard(currentUser())).resolves.toEqual({
      items: [
        {
          userId: 'user-001',
          employeeNo: 'E001',
          userName: 'Alice',
          departmentId: 'department-001',
          departmentName: 'Operations',
          status: 'working',
          statusLabel: '在岗',
          isDefault: true,
        },
        {
          userId: 'user-002',
          employeeNo: 'E002',
          userName: 'Bob',
          departmentId: 'department-001',
          departmentName: 'Operations',
          status: 'business_trip',
          statusLabel: '出差',
          isDefault: false,
          startAt: '2026-05-25T01:00:00.000Z',
          endAt: '2026-05-25T09:00:00.000Z',
          remark: 'client visit',
          recordId: 'record-001',
        },
        {
          userId: 'user-003',
          employeeNo: 'E003',
          userName: 'Carol',
          departmentId: 'department-001',
          departmentName: 'Operations',
          status: 'working',
          statusLabel: '在岗',
          isDefault: true,
        },
      ],
    });

    expect(repository.listActiveRecords).toHaveBeenCalledWith(
      expect.objectContaining({
        enterpriseId: 'enterprise-001',
        userIds: ['user-001', 'user-002', 'user-003'],
      }),
    );
    expect(repository.listActiveRecords.mock.calls[0][0]).not.toHaveProperty('departmentIds');
    expect(repository.ensurePresetStatusTypes).not.toHaveBeenCalled();
  });

  it('uses realtime roster department instead of record snapshot department', async () => {
    employeeLookup.listEmployeesByScope.mockResolvedValue([
      employee({
        id: 'user-002',
        employeeNo: 'E002',
        name: 'Bob',
        departmentId: 'department-live',
        departmentName: 'Live Department',
      }),
    ]);
    repository.listStatusTypes.mockResolvedValue(statusTypes());
    repository.listActiveRecords.mockResolvedValue([
      createRecord({
        userId: 'user-002',
        departmentId: 'department-snapshot',
        departmentName: 'Snapshot Department',
      }),
    ]);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'department',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentId: 'department-live',
      departmentIds: ['department-live'],
      degradedFromCustom: false,
    });

    await expect(service.getBoard(currentUser())).resolves.toEqual({
      items: [
        expect.objectContaining({
          userId: 'user-002',
          departmentId: 'department-live',
          departmentName: 'Live Department',
          isDefault: false,
        }),
      ],
    });
  });

  it('falls back to raw status key when an active record key has no dictionary label', async () => {
    employeeLookup.listEmployeesByScope.mockResolvedValue([employee({ id: 'user-002' })]);
    repository.listStatusTypes.mockResolvedValue(statusTypes());
    repository.listActiveRecords.mockResolvedValue([
      createRecord({ userId: 'user-002', status: 'unknown_key' }),
    ]);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'company',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentIds: [],
      degradedFromCustom: false,
    });

    await expect(service.getBoard(currentUser())).resolves.toEqual({
      items: [expect.objectContaining({ status: 'unknown_key', statusLabel: 'unknown_key' })],
    });
  });

  it('keeps the newest active record when legacy data contains overlapping records', async () => {
    employeeLookup.listEmployeesByScope.mockResolvedValue([employee({ id: 'user-002' })]);
    repository.listStatusTypes.mockResolvedValue(statusTypes());
    repository.listActiveRecords.mockResolvedValue([
      createRecord({
        id: 'record-newest',
        userId: 'user-002',
        status: 'business_trip',
      }),
      createRecord({
        id: 'record-older',
        userId: 'user-002',
        status: 'leave',
      }),
    ]);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'company',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentIds: [],
      degradedFromCustom: false,
    });

    await expect(service.getBoard(currentUser())).resolves.toEqual({
      items: [
        expect.objectContaining({
          userId: 'user-002',
          recordId: 'record-newest',
          status: 'business_trip',
          statusLabel: '出差',
        }),
      ],
    });
  });

  it('maps self scope to listEmployeesByIds without using listEmployeesByScope', async () => {
    employeeLookup.listEmployeesByIds.mockResolvedValue([employee({ id: 'user-001' })]);
    repository.listActiveRecords.mockResolvedValue([]);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'self',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentIds: [],
      degradedFromCustom: false,
    });

    await service.getBoard(currentUser());

    expect(scopeService.resolveScope).toHaveBeenCalledWith(currentUser(), 'presence');
    expect(employeeLookup.listEmployeesByIds).toHaveBeenCalledWith('enterprise-001', ['user-001']);
    expect(employeeLookup.listEmployeesByScope).not.toHaveBeenCalled();
    expect(repository.listActiveRecords).toHaveBeenCalledWith(
      expect.objectContaining({
        enterpriseId: 'enterprise-001',
        userIds: ['user-001'],
      }),
    );
    expect(repository.listActiveRecords.mock.calls[0][0]).not.toHaveProperty('departmentIds');
  });

  it('maps company scope to listEmployeesByScope with undefined departmentIds', async () => {
    employeeLookup.listEmployeesByScope.mockResolvedValue([employee({ id: 'user-001' })]);
    repository.listActiveRecords.mockResolvedValue([]);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'company',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentIds: [],
      degradedFromCustom: false,
    });

    await service.getBoard(currentUser());

    expect(employeeLookup.listEmployeesByScope).toHaveBeenCalledWith('enterprise-001');
    expect(repository.listActiveRecords.mock.calls[0][0]).toEqual(
      expect.objectContaining({ userIds: ['user-001'] }),
    );
    expect(repository.listActiveRecords.mock.calls[0][0]).not.toHaveProperty('departmentIds');
  });

  it('maps department scope to listEmployeesByScope and queries active records by roster userIds', async () => {
    employeeLookup.listEmployeesByScope.mockResolvedValue([employee({ id: 'user-002' })]);
    repository.listActiveRecords.mockResolvedValue([]);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'department',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentId: 'department-001',
      departmentIds: ['department-001'],
      degradedFromCustom: false,
    });

    await service.getBoard(currentUser());

    expect(employeeLookup.listEmployeesByScope).toHaveBeenCalledWith('enterprise-001', [
      'department-001',
    ]);
    expect(repository.listActiveRecords).toHaveBeenCalledWith(
      expect.objectContaining({
        userIds: ['user-002'],
      }),
    );
    expect(repository.listActiveRecords.mock.calls[0][0]).not.toHaveProperty('departmentIds');
  });

  it('maps department_tree scope to listEmployeesByScope with resolved departmentIds', async () => {
    employeeLookup.listEmployeesByScope.mockResolvedValue([
      employee({ id: 'user-002' }),
      employee({ id: 'user-003' }),
    ]);
    repository.listActiveRecords.mockResolvedValue([]);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'department_tree',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentId: 'department-001',
      departmentIds: ['department-001', 'department-002'],
      degradedFromCustom: false,
    });

    await service.getBoard(currentUser());

    expect(employeeLookup.listEmployeesByScope).toHaveBeenCalledWith('enterprise-001', [
      'department-001',
      'department-002',
    ]);
    expect(repository.listActiveRecords.mock.calls[0][0]).toEqual(
      expect.objectContaining({ userIds: ['user-002', 'user-003'] }),
    );
  });

  it('short-circuits empty rosters without querying active records', async () => {
    employeeLookup.listEmployeesByScope.mockResolvedValue([]);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'department',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentIds: [],
      degradedFromCustom: false,
    });

    await expect(service.getBoard(currentUser())).resolves.toEqual({ items: [] });

    expect(repository.listActiveRecords).not.toHaveBeenCalled();
  });

  it('rejects board rendering when the enterprise has no active default status type', async () => {
    employeeLookup.listEmployeesByScope.mockResolvedValue([employee({ id: 'user-001' })]);
    repository.listStatusTypes.mockResolvedValue([
      {
        ...statusTypes()[1],
        isDefault: false,
      },
    ]);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'company',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentIds: [],
      degradedFromCustom: false,
    });

    await expect(service.getBoard(currentUser())).rejects.toBeInstanceOf(BadRequestException);
  });

  it('ensures preset status types only when no active default exists before reading labels again', async () => {
    employeeLookup.listEmployeesByScope.mockResolvedValue([employee({ id: 'user-001' })]);
    repository.listStatusTypes.mockResolvedValueOnce([]).mockResolvedValueOnce(statusTypes());
    repository.listActiveRecords.mockResolvedValue([]);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'company',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentIds: [],
      degradedFromCustom: false,
    });

    await expect(service.getBoard(currentUser())).resolves.toEqual({
      items: [expect.objectContaining({ isDefault: true, status: 'working' })],
    });

    expect(repository.ensurePresetStatusTypes).toHaveBeenCalledWith('enterprise-001');
    expect(repository.ensurePresetStatusTypes).toHaveBeenCalledTimes(1);
    expect(repository.listStatusTypes).toHaveBeenCalledTimes(2);
  });

  it('returns current employee status for company scope', async () => {
    const record = createRecord({ userId: 'user-002' });
    repository.listActiveRecords.mockResolvedValue([record]);
    repository.listStatusTypes.mockResolvedValue(statusTypes());
    scopeService.matchesScope.mockReturnValue(true);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'company',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentIds: [],
      degradedFromCustom: false,
    });

    await expect(service.getEmployeeStatus(currentUser(), 'user-002')).resolves.toEqual({
      record,
      statusLabel: '出差',
    });

    expect(employeeLookup.listEmployeesByIds).toHaveBeenCalledWith('enterprise-001', ['user-002']);
    expect(scopeService.matchesScope).toHaveBeenCalledWith(
      { id: 'user-002', enterpriseId: 'enterprise-001', departmentId: 'department-002' },
      expect.objectContaining({ kind: 'company' }),
    );
    expect(repository.listActiveRecords).toHaveBeenCalledWith(
      expect.objectContaining({
        enterpriseId: 'enterprise-001',
        userIds: ['user-002'],
      }),
    );
    expect(repository.listActiveRecords.mock.calls[0][0]).not.toHaveProperty('departmentIds');
    expect(repository.listStatusTypes).toHaveBeenCalledWith('enterprise-001', {
      includeArchived: true,
    });
  });

  it('uses an archived status type label for an active employee record', async () => {
    const record = createRecord({ userId: 'user-002', status: 'leave' });
    repository.listActiveRecords.mockResolvedValue([record]);
    repository.listStatusTypes.mockResolvedValue([
      { ...statusTypes()[1], key: 'leave', label: '已归档休假', status: 'archived' },
    ]);
    scopeService.matchesScope.mockReturnValue(true);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'company',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentIds: [],
      degradedFromCustom: false,
    });

    await expect(service.getEmployeeStatus(currentUser(), 'user-002')).resolves.toEqual({
      record,
      statusLabel: '已归档休假',
    });

    expect(repository.listStatusTypes).toHaveBeenCalledWith('enterprise-001', {
      includeArchived: true,
    });
  });

  it('falls back to the status key when the dictionary no longer contains an active record status', async () => {
    const record = createRecord({ userId: 'user-002', status: 'client_visit' });
    repository.listActiveRecords.mockResolvedValue([record]);
    repository.listStatusTypes.mockResolvedValue([]);
    scopeService.matchesScope.mockReturnValue(true);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'company',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentIds: [],
      degradedFromCustom: false,
    });

    await expect(service.getEmployeeStatus(currentUser(), 'user-002')).resolves.toEqual({
      record,
      statusLabel: 'client_visit',
    });
  });

  it('omits statusLabel and avoids dictionary reads when an in-scope employee has no active record', async () => {
    repository.listActiveRecords.mockResolvedValue([]);
    scopeService.matchesScope.mockReturnValue(true);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'company',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentIds: [],
      degradedFromCustom: false,
    });

    await expect(service.getEmployeeStatus(currentUser(), 'user-002')).resolves.toEqual({
      record: null,
    });

    expect(repository.listStatusTypes).not.toHaveBeenCalled();
  });

  it('returns null for other employees under self scope without querying repository', async () => {
    scopeService.matchesScope.mockReturnValue(false);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'self',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentIds: [],
      degradedFromCustom: false,
    });

    await expect(service.getEmployeeStatus(currentUser(), 'user-002')).resolves.toEqual({
      record: null,
    });

    expect(employeeLookup.listEmployeesByIds).toHaveBeenCalledWith('enterprise-001', ['user-002']);
    expect(scopeService.matchesScope).toHaveBeenCalled();
    expect(repository.listActiveRecords).not.toHaveBeenCalled();
    expect(repository.listStatusTypes).not.toHaveBeenCalled();
  });

  it('returns null when the realtime subject department is outside department scope', async () => {
    scopeService.matchesScope.mockReturnValue(false);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'department_tree',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentId: 'department-001',
      departmentIds: ['department-001', 'department-002'],
      degradedFromCustom: false,
    });

    await expect(service.getEmployeeStatus(currentUser(), 'user-002')).resolves.toEqual({
      record: null,
    });

    expect(scopeService.matchesScope).toHaveBeenCalledWith(
      { id: 'user-002', enterpriseId: 'enterprise-001', departmentId: 'department-002' },
      expect.objectContaining({ departmentIds: ['department-001', 'department-002'] }),
    );
    expect(repository.listActiveRecords).not.toHaveBeenCalled();
  });

  it('returns current employee status after realtime department scope allows access', async () => {
    const record = createRecord({ userId: 'user-002', departmentId: 'old-department' });
    repository.listActiveRecords.mockResolvedValue([record]);
    scopeService.matchesScope.mockReturnValue(true);
    employeeLookup.listEmployeesByIds.mockResolvedValue([
      {
        id: 'user-002',
        employeeNo: 'E002',
        name: 'Bob',
        departmentId: 'department-001',
        departmentName: 'Operations',
      },
    ]);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'department',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentId: 'department-001',
      departmentIds: ['department-001'],
      degradedFromCustom: false,
    });

    await expect(service.getEmployeeStatus(currentUser(), 'user-002')).resolves.toEqual({
      record,
      statusLabel: 'business_trip',
    });

    expect(repository.listActiveRecords).toHaveBeenCalledWith(
      expect.objectContaining({
        userIds: ['user-002'],
      }),
    );
    expect(repository.listActiveRecords.mock.calls[0][0]).not.toHaveProperty('departmentIds');
  });

  it('returns null when the target employee does not exist', async () => {
    employeeLookup.listEmployeesByIds.mockResolvedValue([]);
    scopeService.resolveScope.mockResolvedValue({
      kind: 'company',
      userId: 'user-001',
      enterpriseId: 'enterprise-001',
      departmentIds: [],
      degradedFromCustom: false,
    });

    await expect(service.getEmployeeStatus(currentUser(), 'missing-user')).resolves.toEqual({
      record: null,
    });

    expect(scopeService.matchesScope).not.toHaveBeenCalled();
    expect(repository.listActiveRecords).not.toHaveBeenCalled();
  });

  describe('exportBoard', () => {
    const allColumns = [...PRESENCE_EXPORT_BASE_COLUMNS];
    const payloadLimit = PRESENCE_EXPORT_MAX_PAYLOAD_BYTES;

    function companyScope() {
      return {
        kind: 'company' as const,
        userId: 'user-001',
        enterpriseId: 'enterprise-001',
        departmentIds: [],
        degradedFromCustom: false,
      };
    }

    function exportOptions(overrides: Partial<PresenceBoardExportOptions> = {}) {
      return { columns: allColumns, includeFormFields: false, ...overrides };
    }

    function formValue(overrides: Partial<PresenceFormsLinkValueView> = {}) {
      return {
        fieldKey: 'destination',
        label: '目的地',
        fieldType: 'text',
        value: '上海',
        sortOrder: 1,
        ...overrides,
      };
    }

    function formRecord(
      recordId: string,
      values: PresenceFormsLinkValueView[],
      overrides: Partial<PresenceFormsLinkRecordView> = {},
    ): PresenceFormsLinkRecordView {
      return {
        recordId,
        slotKey: 'presence.status.business_trip',
        subjectId: 'user-001',
        values,
        ...overrides,
      };
    }

    async function exportError() {
      return service.exportBoard(currentUser(), exportOptions(), {}).catch((error: unknown) => error);
    }

    it('reuses the getBoard roster/scope/records pipeline and writes rows in the same order', async () => {
      const roster = [
        employee({ id: 'user-001', employeeNo: 'E001', name: 'Alice' }),
        employee({ id: 'user-002', employeeNo: 'E002', name: 'Bob' }),
        employee({ id: 'user-003', employeeNo: 'E003', name: 'Carol' }),
      ];
      employeeLookup.listEmployeesByScope.mockResolvedValue(roster);
      repository.listStatusTypes.mockResolvedValue(statusTypes());
      repository.listActiveRecords.mockResolvedValue([
        createRecord({
          id: 'record-002',
          userId: 'user-002',
          employeeNo: 'E002',
          userName: 'Bob',
          remark: '客户拜访',
        }),
      ]);
      scopeService.resolveScope.mockResolvedValue(companyScope());

      const board = await service.getBoard(currentUser());
      const { buffer } = await service.exportBoard(currentUser(), exportOptions(), {
        traceId: 'trace-export',
      });

      expect(buffer.subarray(0, 2).toString('utf8')).toBe('PK');
      const rows = readWorkbookRows(buffer);
      expect(rows[0]).toEqual(['姓名', '工号', '部门', '状态', '开始时间', '结束时间', '备注']);
      expect(rows.slice(1).map((row) => row[0])).toEqual(['Alice', 'Bob', 'Carol']);
      expect(rows.slice(1).map((row) => row[1])).toEqual(['E001', 'E002', 'E003']);
      expect(rows[1].slice(0, 7)).toEqual([
        'Alice',
        'E001',
        'Operations',
        '在岗',
        '',
        '',
        '',
      ]);
      expect(rows[2].slice(0, 7)).toEqual([
        'Bob',
        'E002',
        'Operations',
        '出差',
        '2026-05-25T01:00:00.000Z',
        '2026-05-25T09:00:00.000Z',
        '客户拜访',
      ]);
      expect(rows.slice(1).map((row) => row[0])).toEqual(board.items.map((item) => item.userName));

      expect(scopeService.resolveScope).toHaveBeenCalledTimes(2);
      expect(scopeService.resolveScope).toHaveBeenCalledWith(currentUser(), 'presence');
      expect(employeeLookup.listEmployeesByScope).toHaveBeenCalledTimes(2);
      expect(repository.listActiveRecords).toHaveBeenCalledTimes(2);
      expect(repository.listActiveRecords).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          enterpriseId: 'enterprise-001',
          userIds: ['user-001', 'user-002', 'user-003'],
        }),
      );
      expect(repository.listActiveRecords.mock.calls[1][0]).not.toHaveProperty('departmentIds');
    });

    it('writes a header-only xlsx and exactly one audit record for an empty roster export', async () => {
      employeeLookup.listEmployeesByScope.mockResolvedValue([]);
      scopeService.resolveScope.mockResolvedValue(companyScope());

      const { buffer } = await service.exportBoard(
        currentUser(),
        exportOptions({ includeFormFields: true }),
        { traceId: 'trace-zero', ip: '203.0.113.11', userAgent: 'vitest-agent' },
      );

      expect(buffer.subarray(0, 2).toString('utf8')).toBe('PK');
      expect(readWorkbookRows(buffer)).toEqual([
        ['姓名', '工号', '部门', '状态', '开始时间', '结束时间', '备注'],
      ]);
      expect(repository.listActiveRecords).not.toHaveBeenCalled();
      expect(repository.sumActiveRecordTextBytes).not.toHaveBeenCalled();
      expect(formsLink.getStatusFormRecords).not.toHaveBeenCalled();
      expect(auditService.record).toHaveBeenCalledTimes(1);
      expect(auditService.record).toHaveBeenCalledWith({
        actorUserId: 'user-001',
        actorAccount: 'alice',
        action: 'presence.board.export',
        resourceType: 'presence.board',
        traceId: 'trace-zero',
        ip: '203.0.113.11',
        userAgent: 'vitest-agent',
        result: 'success',
        metadata: {
          enterpriseId: 'enterprise-001',
          scope: { kind: 'company', departmentIds: [], degradedFromCustom: false },
          columns: { base: allColumns, forms: [] },
          rowCount: 0,
        },
      });
    });

    it('rejects more than 10,000 roster rows before loading active records or forms', async () => {
      const roster = Array.from({ length: PRESENCE_EXPORT_MAX_ROWS + 1 }, (_, index) =>
        employee({ id: `user-${index}`, employeeNo: `E${index}`, name: `Name ${index}` }),
      );
      employeeLookup.listEmployeesByScope.mockResolvedValue(roster);
      scopeService.resolveScope.mockResolvedValue(companyScope());

      const error = await exportError();

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        code: 'PRESENCE_EXPORT_ROW_LIMIT_EXCEEDED',
        status: 413,
        details: { limit: 10000 },
      });
      expect(repository.listActiveRecords).not.toHaveBeenCalled();
      expect(repository.sumActiveRecordTextBytes).not.toHaveBeenCalled();
      expect(formsLink.getStatusFormRecords).not.toHaveBeenCalled();
      expect(auditService.record).not.toHaveBeenCalled();

      repository.listActiveRecords.mockResolvedValue([]);
      const board = await service.getBoard(currentUser());
      expect(board.items).toHaveLength(PRESENCE_EXPORT_MAX_ROWS + 1);

      employeeLookup.listEmployeesByScope.mockResolvedValue(roster.slice(0, PRESENCE_EXPORT_MAX_ROWS));
      const result = await service.exportBoard(
        currentUser(),
        exportOptions({ columns: ['userName'] }),
        {},
      );
      expect(result.buffer.subarray(0, 2).toString('utf8')).toBe('PK');
    });

    it('rejects an oversized base payload via sumActiveRecordTextBytes before loading active records', async () => {
      const roster = [
        employee({ id: 'user-001', employeeNo: 'E001', name: 'Alice' }),
        employee({ id: 'user-002', employeeNo: 'E002', name: 'Bob' }),
      ];
      employeeLookup.listEmployeesByScope.mockResolvedValue(roster);
      scopeService.resolveScope.mockResolvedValue(companyScope());
      repository.sumActiveRecordTextBytes.mockResolvedValue(payloadLimit);
      const rosterBytes = roster.reduce((total, item) => total + rosterTextBytes(item), 0);

      const error = await exportError();

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        code: 'PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED',
        status: 413,
        details: { limit: payloadLimit, usedBytes: rosterBytes + payloadLimit, stage: 'base' },
      });
      expect(repository.sumActiveRecordTextBytes).toHaveBeenCalledWith({
        enterpriseId: 'enterprise-001',
        at: expect.any(String),
        userIds: ['user-001', 'user-002'],
      });
      expect(repository.listActiveRecords).not.toHaveBeenCalled();
      expect(formsLink.getStatusFormRecords).not.toHaveBeenCalled();
      expect(auditService.record).not.toHaveBeenCalled();
    });

    it('does not run the export byte precheck for getBoard', async () => {
      employeeLookup.listEmployeesByScope.mockResolvedValue([employee({ id: 'user-001' })]);
      scopeService.resolveScope.mockResolvedValue(companyScope());
      repository.listActiveRecords.mockResolvedValue([]);

      await expect(service.getBoard(currentUser())).resolves.toEqual({
        items: [expect.objectContaining({ isDefault: true })],
      });
      expect(repository.sumActiveRecordTextBytes).not.toHaveBeenCalled();
    });

    it('re-checks the materialized base payload before forms, rendering, and audit even when forms are disabled', async () => {
      const hugeRemark = 'x'.repeat(payloadLimit);
      employeeLookup.listEmployeesByScope.mockResolvedValue([employee({ id: 'user-001' })]);
      scopeService.resolveScope.mockResolvedValue(companyScope());
      repository.listStatusTypes.mockResolvedValue(statusTypes());
      repository.listActiveRecords.mockResolvedValue([
        createRecord({ userId: 'user-001', remark: hugeRemark }),
      ]);

      const error = await service.exportBoard(
        currentUser(),
        exportOptions({ columns: ['userName'], includeFormFields: false }),
        {},
      ).catch((reason: unknown) => reason);

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        code: 'PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED',
        status: 413,
        details: { limit: payloadLimit, stage: 'base' },
      });
      expect((error as ApiError).details).toMatchObject({
        usedBytes: expect.any(Number),
      });
      expect(((error as ApiError).details as { usedBytes: number }).usedBytes).toBeGreaterThan(
        payloadLimit,
      );
      expect(formsLink.getStatusFormRecords).not.toHaveBeenCalled();
      expect(auditService.record).not.toHaveBeenCalled();
    });

    it('rejects 101 dynamic columns before rendering and allows exactly 100', async () => {
      employeeLookup.listEmployeesByScope.mockResolvedValue([employee({ id: 'user-001' })]);
      scopeService.resolveScope.mockResolvedValue(companyScope());
      repository.listStatusTypes.mockResolvedValue(statusTypes());
      repository.listActiveRecords.mockResolvedValue([
        createRecord({ userId: 'user-001', formRecordId: 'form-001' }),
      ]);
      const makeValues = (count: number) =>
        Array.from({ length: count }, (_, index) =>
          formValue({ fieldKey: `field_${index}`, label: `字段${index}`, sortOrder: index + 1 }),
        );
      vi.mocked(formsLink.getStatusFormRecords).mockResolvedValue({
        records: [formRecord('form-001', makeValues(101))],
        usedBytes: 10,
        budgetExceeded: false,
      });

      const error = await service
        .exportBoard(currentUser(), exportOptions({ includeFormFields: true }), {})
        .catch((reason: unknown) => reason);

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        code: 'PRESENCE_EXPORT_COLUMN_LIMIT_EXCEEDED',
        status: 413,
        details: { limit: 100 },
      });
      expect(auditService.record).not.toHaveBeenCalled();

      vi.mocked(formsLink.getStatusFormRecords).mockResolvedValue({
        records: [formRecord('form-001', makeValues(100))],
        usedBytes: 10,
        budgetExceeded: false,
      });
      const allowed = await service.exportBoard(
        currentUser(),
        exportOptions({ includeFormFields: true }),
        {},
      );
      expect(allowed.buffer.subarray(0, 2).toString('utf8')).toBe('PK');
      expect(auditService.record).toHaveBeenCalledTimes(1);
      expect(
        (auditService.record.mock.calls[0][0] as { metadata: { columns: { forms: unknown[] } } })
          .metadata.columns.forms,
      ).toHaveLength(100);
    });

    it('rejects more than 500,000 data cells before rendering', async () => {
      const roster = Array.from({ length: 10_000 }, (_, index) =>
        employee({ id: `user-${index}`, employeeNo: `E${index}`, name: `N${index}` }),
      );
      employeeLookup.listEmployeesByScope.mockResolvedValue(roster);
      scopeService.resolveScope.mockResolvedValue(companyScope());
      repository.listStatusTypes.mockResolvedValue(statusTypes());
      repository.listActiveRecords.mockResolvedValue([
        createRecord({ userId: 'user-0', formRecordId: 'form-001' }),
      ]);
      vi.mocked(formsLink.getStatusFormRecords).mockResolvedValue({
        records: [
          formRecord(
            'form-001',
            Array.from({ length: 44 }, (_, index) =>
              formValue({ fieldKey: `field_${index}`, label: `字段${index}`, sortOrder: index + 1 }),
            ),
            { subjectId: 'user-0' },
          ),
        ],
        usedBytes: 10,
        budgetExceeded: false,
      });

      const error = await service
        .exportBoard(currentUser(), exportOptions({ includeFormFields: true }), {})
        .catch((reason: unknown) => reason);

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        code: 'PRESENCE_EXPORT_CELL_LIMIT_EXCEEDED',
        status: 413,
        details: { limit: 500_000 },
      });
      expect(auditService.record).not.toHaveBeenCalled();
    });

    it('passes the remaining payload budget to the forms port and maps budgetExceeded or overflow to 413', async () => {
      employeeLookup.listEmployeesByScope.mockResolvedValue([employee({ id: 'user-001' })]);
      scopeService.resolveScope.mockResolvedValue(companyScope());
      repository.listStatusTypes.mockResolvedValue(statusTypes());
      repository.listActiveRecords.mockResolvedValue([
        createRecord({ userId: 'user-001', formRecordId: 'form-001' }),
      ]);
      const board = await service.getBoard(currentUser());
      const baseUsedBytes = measureBasePayloadBytes(board.items);
      const remaining = payloadLimit - baseUsedBytes;

      vi.mocked(formsLink.getStatusFormRecords).mockResolvedValue({
        records: [formRecord('form-001', [formValue()])],
        usedBytes: 10,
        budgetExceeded: true,
      });
      const budgetError = await service
        .exportBoard(currentUser(), exportOptions({ includeFormFields: true }), {})
        .catch((reason: unknown) => reason);
      expect(formsLink.getStatusFormRecords).toHaveBeenCalledWith(currentUser(), ['form-001'], {
        maxPayloadBytes: remaining,
      });
      expect(budgetError).toMatchObject({
        code: 'PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED',
        status: 413,
        details: { limit: payloadLimit, usedBytes: baseUsedBytes + 10, stage: 'forms' },
      });
      expect(auditService.record).not.toHaveBeenCalled();

      vi.mocked(formsLink.getStatusFormRecords).mockResolvedValue({
        records: [],
        usedBytes: remaining + 1,
        budgetExceeded: false,
      });
      const overflowError = await service
        .exportBoard(currentUser(), exportOptions({ includeFormFields: true }), {})
        .catch((reason: unknown) => reason);
      expect(overflowError).toMatchObject({
        code: 'PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED',
        status: 413,
        details: { limit: payloadLimit, usedBytes: payloadLimit + 1, stage: 'forms' },
      });
      expect(auditService.record).not.toHaveBeenCalled();

      vi.mocked(formsLink.getStatusFormRecords).mockResolvedValue({
        records: [],
        usedBytes: remaining,
        budgetExceeded: false,
      });
      const boundary = await service.exportBoard(
        currentUser(),
        exportOptions({ includeFormFields: true }),
        {},
      );
      expect(boundary.buffer.subarray(0, 2).toString('utf8')).toBe('PK');
      expect(auditService.record).toHaveBeenCalledTimes(1);
    });

    it('rejects when the remaining payload budget is already exhausted and candidates exist', async () => {
      employeeLookup.listEmployeesByScope.mockResolvedValue([employee({ id: 'user-001' })]);
      scopeService.resolveScope.mockResolvedValue(companyScope());
      repository.listStatusTypes.mockResolvedValue(statusTypes());
      repository.listActiveRecords.mockResolvedValue([
        createRecord({ userId: 'user-001', formRecordId: 'form-001' }),
      ]);
      const { items: shortItems } = await service.getBoard(currentUser());
      const shortRemarkBytes = Buffer.byteLength(shortItems[0].remark ?? '', 'utf8');
      const shortBase = measureBasePayloadBytes(shortItems);
      const targetRemarkLength = payloadLimit - (shortBase - shortRemarkBytes);
      repository.listActiveRecords.mockResolvedValue([
        createRecord({
          userId: 'user-001',
          formRecordId: 'form-001',
          remark: 'x'.repeat(targetRemarkLength),
        }),
      ]);

      const error = await service
        .exportBoard(currentUser(), exportOptions({ includeFormFields: true }), {})
        .catch((reason: unknown) => reason);

      expect(error).toMatchObject({
        code: 'PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED',
        status: 413,
        details: { limit: payloadLimit, usedBytes: payloadLimit, stage: 'forms' },
      });
      expect(formsLink.getStatusFormRecords).not.toHaveBeenCalled();
      expect(auditService.record).not.toHaveBeenCalled();
    });

    it('never calls forms for includeFormFields=false and fails loud when forms wiring is missing', async () => {
      employeeLookup.listEmployeesByScope.mockResolvedValue([employee({ id: 'user-001' })]);
      scopeService.resolveScope.mockResolvedValue(companyScope());
      repository.listStatusTypes.mockResolvedValue(statusTypes());
      repository.listActiveRecords.mockResolvedValue([
        createRecord({ userId: 'user-001', formRecordId: 'form-001' }),
      ]);

      const withoutForms = await service.exportBoard(currentUser(), exportOptions(), {});
      expect(withoutForms.buffer.subarray(0, 2).toString('utf8')).toBe('PK');
      expect(formsLink.getStatusFormRecords).not.toHaveBeenCalled();
      expect(auditService.record).toHaveBeenCalledTimes(1);

      service = new PresenceStatusService(
        repository,
        scopeService,
        employeeLookup,
        auditService,
        eventBus,
        undefined,
      );
      const error = await service
        .exportBoard(currentUser(), exportOptions({ includeFormFields: true }), {})
        .catch((reason: unknown) => reason);
      expect(error).toMatchObject({ code: 'PRESENCE_EXPORT_FORMS_UNAVAILABLE', status: 500 });
      expect(auditService.record).toHaveBeenCalledTimes(1);

      repository.listActiveRecords.mockResolvedValue([]);
      const defaultOnly = await service.exportBoard(
        currentUser(),
        exportOptions({ includeFormFields: true }),
        {},
      );
      expect(defaultOnly.buffer.subarray(0, 2).toString('utf8')).toBe('PK');
      expect(auditService.record).toHaveBeenCalledTimes(2);
    });

    it('pairs records by recordId, subjectId, and slotKey, leaves unmatched rows blank, and audits without values', async () => {
      const roster = [
        employee({ id: 'user-001', employeeNo: 'E001', name: 'Alice' }),
        employee({ id: 'user-002', employeeNo: 'E002', name: 'Bob' }),
      ];
      employeeLookup.listEmployeesByScope.mockResolvedValue(roster);
      scopeService.resolveScope.mockResolvedValue({
        kind: 'department',
        userId: 'user-001',
        enterpriseId: 'enterprise-001',
        departmentId: 'department-001',
        departmentIds: ['department-001'],
        degradedFromCustom: false,
      });
      repository.listStatusTypes.mockResolvedValue(statusTypes());
      repository.listActiveRecords.mockResolvedValue([
        createRecord({ id: 'record-001', userId: 'user-001', formRecordId: 'form-001' }),
        createRecord({ id: 'record-002', userId: 'user-002', formRecordId: 'form-002' }),
      ]);
      vi.mocked(formsLink.getStatusFormRecords).mockResolvedValue({
        records: [
          formRecord('form-001', [
            formValue({ value: 'SECRET_FORM_VALUE_123', label: '目的地' }),
            formValue({ fieldKey: 'note', label: '说明', value: '=SUM(1,2)', sortOrder: 2 }),
          ]),
          formRecord('form-999', [formValue({ fieldKey: 'ghost', label: '越权列', value: 'ghost' })]),
          formRecord(
            'form-001',
            [formValue({ fieldKey: 'ghost', label: '重复记录', value: 'duplicate' })],
            { subjectId: 'user-999' },
          ),
          formRecord('form-002', [formValue({ fieldKey: 'ghost', label: '越权列', value: 'ghost' })], {
            subjectId: 'user-999',
          }),
        ],
        usedBytes: 200,
        budgetExceeded: false,
      });

      const { buffer } = await service.exportBoard(
        currentUser(),
        exportOptions({
          columns: ['remark', 'endAt', 'statusLabel', 'departmentName', 'employeeNo', 'userName', 'startAt'],
          includeFormFields: true,
        }),
        { traceId: 'trace-export', ip: '203.0.113.10', userAgent: 'vitest-agent' },
      );

      const rows = readWorkbookRows(buffer);
      expect(rows[0]).toEqual([
        '姓名',
        '工号',
        '部门',
        '状态',
        '开始时间',
        '结束时间',
        '备注',
        '出差 · 目的地',
        '出差 · 说明',
      ]);
      expect(rows[1].slice(7)).toEqual(["SECRET_FORM_VALUE_123", "'=SUM(1,2)"]);
      expect(rows[2].slice(7)).toEqual(['', '']);
      expect(rows.flat().join('|')).not.toContain('ghost');

      expect(auditService.record).toHaveBeenCalledTimes(1);
      const auditPayload = auditService.record.mock.calls[0][0] as {
        actorUserId: string;
        actorAccount: string;
        action: string;
        resourceType: string;
        traceId: string;
        ip: string;
        userAgent: string;
        result: string;
        metadata: {
          enterpriseId: string;
          scope: { kind: string; departmentIds: string[]; degradedFromCustom: boolean };
          columns: {
            base: string[];
            forms: Array<{ slotKey: string; fieldKey: string; label: string }>;
          };
          rowCount: number;
        };
      };
      expect(auditPayload).toEqual({
        actorUserId: 'user-001',
        actorAccount: 'alice',
        action: 'presence.board.export',
        resourceType: 'presence.board',
        traceId: 'trace-export',
        ip: '203.0.113.10',
        userAgent: 'vitest-agent',
        result: 'success',
        metadata: {
          enterpriseId: 'enterprise-001',
          scope: {
            kind: 'department',
            departmentIds: ['department-001'],
            degradedFromCustom: false,
          },
          columns: {
            base: allColumns,
            forms: [
              { slotKey: 'presence.status.business_trip', fieldKey: 'destination', label: '出差 · 目的地' },
              { slotKey: 'presence.status.business_trip', fieldKey: 'note', label: '出差 · 说明' },
            ],
          },
          rowCount: 2,
        },
      });
      expect(JSON.stringify(auditService.record.mock.calls)).not.toContain('SECRET_FORM_VALUE_123');
      expect(JSON.stringify(auditService.record.mock.calls)).not.toContain('Alice');
    });

    it('propagates forms port errors without auditing', async () => {
      employeeLookup.listEmployeesByScope.mockResolvedValue([employee({ id: 'user-001' })]);
      scopeService.resolveScope.mockResolvedValue(companyScope());
      repository.listStatusTypes.mockResolvedValue(statusTypes());
      repository.listActiveRecords.mockResolvedValue([
        createRecord({ userId: 'user-001', formRecordId: 'form-001' }),
      ]);
      const failure = new Error('forms db is down');
      vi.mocked(formsLink.getStatusFormRecords).mockRejectedValue(failure);

      await expect(
        service.exportBoard(currentUser(), exportOptions({ includeFormFields: true }), {}),
      ).rejects.toBe(failure);
      expect(auditService.record).not.toHaveBeenCalled();
    });

    it('does not return a file when the success audit fails', async () => {
      employeeLookup.listEmployeesByScope.mockResolvedValue([employee({ id: 'user-001' })]);
      scopeService.resolveScope.mockResolvedValue(companyScope());
      repository.listStatusTypes.mockResolvedValue(statusTypes());
      repository.listActiveRecords.mockResolvedValue([]);
      auditService.record.mockRejectedValue(new Error('audit storage is down'));

      await expect(service.exportBoard(currentUser(), exportOptions(), {})).rejects.toThrow(
        'audit storage is down',
      );
      expect(auditService.record).toHaveBeenCalledTimes(1);
    });
  });
});

type MockPresenceRepository = {
  [K in keyof PresenceRepository]: ReturnType<typeof vi.fn>;
};

interface MockPlatformScopePort extends PlatformScopePort {
  resolveScope: ReturnType<typeof vi.fn>;
  matchesScope: ReturnType<typeof vi.fn>;
}

interface MockPlatformEmployeeLookupPort extends PlatformEmployeeLookupPort {
  listEmployeesByIds: ReturnType<typeof vi.fn>;
  listEmployeesByScope: ReturnType<typeof vi.fn>;
}

interface MockPlatformAuditPort extends PlatformAuditPort {
  record: ReturnType<typeof vi.fn>;
}

interface MockEventBus extends EventBus {
  publish: ReturnType<typeof vi.fn>;
  subscribe: ReturnType<typeof vi.fn>;
}

function createRepositoryMock(): MockPresenceRepository {
  return {
    listActiveRecords: vi.fn(),
    sumActiveRecordTextBytes: vi.fn().mockResolvedValue(0),
    listUserRecords: vi.fn(),
    createRecord: vi.fn(),
    cancelRecord: vi.fn(),
    findOverlappingRecord: vi.fn(),
    ensurePresetStatusTypes: vi.fn(),
    listStatusTypes: vi.fn(async () => [
      {
        id: 'status-working',
        enterpriseId: 'enterprise-001',
        key: 'working',
        label: '在岗',
        isPreset: true,
        isDefault: true,
        status: 'active',
        sortOrder: 10,
        createdAt: '2026-05-25T00:00:00.000Z',
        updatedAt: '2026-05-25T00:00:00.000Z',
      },
    ]),
    findStatusTypeById: vi.fn(),
    findStatusTypeByKey: vi.fn(async (_enterpriseId, key) => ({
      id: `status-${key}`,
      enterpriseId: 'enterprise-001',
      key,
      label: key === 'business_trip' ? '出差' : key,
      isPreset: true,
      isDefault: key === 'working',
      status: 'active',
      sortOrder: 10,
      createdAt: '2026-05-25T00:00:00.000Z',
      updatedAt: '2026-05-25T00:00:00.000Z',
    })),
    createStatusType: vi.fn(),
    updateStatusType: vi.fn(),
    setDefaultStatusType: vi.fn(),
    setStatusTypeStatus: vi.fn(),
  };
}

function currentUser(): CurrentUserDto {
  return {
    id: 'user-001',
    account: 'alice',
    employeeNo: 'E001',
    name: 'Alice',
    enterpriseId: 'enterprise-001',
    departmentId: 'department-001',
    departmentName: 'Operations',
    roles: ['employee'],
    permissions: [
      { code: presencePermissions.statusCreate, name: 'create', moduleName: 'presence' },
    ],
    dataScopes: {
      profile: ['self'],
      presence: ['self'],
      report: ['self'],
    },
    mustChangePassword: false,
  };
}

function createInput() {
  return {
    status: 'business_trip' as const,
    startAt: '2026-05-25T01:00:00.000Z',
    endAt: '2026-05-25T09:00:00.000Z',
    remark: 'client visit',
  };
}

function createRecord(overrides: Partial<PresenceStatusRecordDto> = {}): PresenceStatusRecordDto {
  return {
    id: 'record-001',
    enterpriseId: 'enterprise-001',
    userId: 'user-001',
    employeeNo: 'E001',
    userName: 'Alice',
    departmentId: 'department-001',
    departmentName: 'Operations',
    status: 'business_trip',
    startAt: '2026-05-25T01:00:00.000Z',
    endAt: '2026-05-25T09:00:00.000Z',
    remark: 'client visit',
    createdBy: 'user-001',
    createdAt: '2026-05-25T00:00:00.000Z',
    ...overrides,
  };
}

function employee(overrides: Partial<EmployeeLookupDto> = {}): EmployeeLookupDto {
  return {
    id: 'user-001',
    employeeNo: 'E001',
    name: 'Alice',
    departmentId: 'department-001',
    departmentName: 'Operations',
    ...overrides,
  };
}

function rosterTextBytes(employee: EmployeeLookupDto): number {
  return (
    Buffer.byteLength(employee.id, 'utf8') +
    Buffer.byteLength(employee.name, 'utf8') +
    Buffer.byteLength(employee.employeeNo, 'utf8') +
    Buffer.byteLength(employee.departmentId ?? '', 'utf8') +
    Buffer.byteLength(employee.departmentName ?? '', 'utf8')
  );
}

function readWorkbookRows(buffer: Buffer): string[][] {
  const entries = unzipSync(new Uint8Array(buffer));
  const sharedXml = entries['xl/sharedStrings.xml']
    ? strFromU8(entries['xl/sharedStrings.xml'])
    : '';
  const sharedStrings = [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((match) =>
    decodeXml(
      [...match[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((text) => text[1]).join(''),
    ),
  );
  const sheetXml = entries['xl/worksheets/sheet1.xml']
    ? strFromU8(entries['xl/worksheets/sheet1.xml'])
    : '';
  const rows = [...sheetXml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((rowMatch) => {
    const cells: string[] = [];
    const cellPattern = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    for (const cellMatch of rowMatch[1].matchAll(cellPattern)) {
      const attributes = cellMatch[1];
      const reference = /\br="([A-Z]+)\d+"/.exec(attributes)?.[1] ?? '';
      const columnIndex =
        [...reference].reduce((total, character) => total * 26 + character.charCodeAt(0) - 64, 0) -
        1;
      const type = /\bt="([^"]+)"/.exec(attributes)?.[1];
      const inner = cellMatch[2] ?? '';
      const rawValue = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1] ?? '';
      let value = '';
      if (type === 's') {
        value = sharedStrings[Number(rawValue)] ?? '';
      } else if (type === 'inlineStr') {
        value = decodeXml(
          [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((text) => text[1]).join(''),
        );
      } else {
        value = decodeXml(rawValue);
      }
      if (columnIndex >= 0) {
        cells[columnIndex] = value;
      }
    }
    return Array.from({ length: cells.length }, (_, index) => cells[index] ?? '');
  });
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  return rows.map((row) => Array.from({ length: width }, (_, index) => row[index] ?? ''));
}

function decodeXml(value: string): string {
  return value.replace(
    /&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g,
    (entity, code: string) => {
      if (code === 'amp') return '&';
      if (code === 'lt') return '<';
      if (code === 'gt') return '>';
      if (code === 'quot') return '"';
      if (code === 'apos') return "'";
      if (code.startsWith('#x')) return String.fromCodePoint(Number.parseInt(code.slice(2), 16));
      if (code.startsWith('#')) return String.fromCodePoint(Number.parseInt(code.slice(1), 10));
      return entity;
    },
  );
}

function statusTypes() {
  return [
    {
      id: 'status-working',
      enterpriseId: 'enterprise-001',
      key: 'working',
      label: '在岗',
      isPreset: true,
      isDefault: true,
      status: 'active' as const,
      sortOrder: 10,
      createdAt: '2026-05-25T00:00:00.000Z',
      updatedAt: '2026-05-25T00:00:00.000Z',
    },
    {
      id: 'status-business-trip',
      enterpriseId: 'enterprise-001',
      key: 'business_trip',
      label: '出差',
      isPreset: true,
      isDefault: false,
      status: 'active' as const,
      sortOrder: 20,
      createdAt: '2026-05-25T00:00:00.000Z',
      updatedAt: '2026-05-25T00:00:00.000Z',
    },
  ];
}
