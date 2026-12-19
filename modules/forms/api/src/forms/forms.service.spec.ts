import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { EventBus } from '@work/event-bus';
import type { FileStoragePort } from '@work/files-contract';
import {
  FORM_FIELD_LIMITS,
  formsPermissions,
  type FormActorContext,
  type FormFieldType,
  type FormRecordDto,
} from '@work/forms-contract';
import type {
  CurrentUserDto,
  PlatformAuditPort,
  PlatformEmployeeLookupPort,
  PlatformScopePort,
} from '@work/platform-contract';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemoryFormsRepository } from '../db/in-memory-forms.repository';
import { FormsService } from './forms.service';

describe('FormsService', () => {
  let formsRepository: InMemoryFormsRepository;
  let fileStorage: FileStoragePort;
  let employeeLookup: PlatformEmployeeLookupPort;
  let scopeService: PlatformScopePort;
  let audit: PlatformAuditPort;
  let events: EventBus;
  let service: FormsService;

  beforeEach(() => {
    formsRepository = new InMemoryFormsRepository();
    fileStorage = {
      withUnitOfWork: vi.fn(async (operation) => operation({ kind: 'unit-of-work' })),
      attachFiles: vi.fn(async (_actor, input) =>
        input.fileIds.map((fileId: string) => ({
          id: fileId,
          enterpriseId: 'ent-default',
          provider: 'local',
          storageKey: `ent-default/2026/06/${fileId}`,
          originalName: `${fileId}.txt`,
          mediaType: 'text/plain',
          sizeBytes: 5,
          sha256: 'a'.repeat(64),
          status: 'attached',
          uploadedBy: 'user-1',
          createdAt: '2026-06-05T00:00:00.000Z',
          stagedExpiresAt: '2026-06-06T00:00:00.000Z',
        })),
      ),
      openFile: vi.fn(),
    };
    employeeLookup = {
      listEmployeesByIds: vi.fn(async (_enterpriseId, ids) =>
        ids
          .filter((id: string) => id === 'employee-1')
          .map((id: string) => ({
            id,
            employeeNo: 'E001',
            name: 'Alice',
            departmentId: 'dept-1',
            departmentName: '研发部',
          })),
      ),
      listEmployeesByScope: vi.fn().mockResolvedValue([]),
    };
    scopeService = {
      resolveScope: vi.fn(async (user) => ({
        kind: 'company' as const,
        userId: user.id,
        enterpriseId: user.enterpriseId,
        departmentIds: [],
        degradedFromCustom: false,
      })),
      matchesScope: vi.fn(() => true),
    };
    audit = { record: vi.fn().mockResolvedValue(undefined) };
    events = eventBus();
    service = new FormsService(
      formsRepository,
      fileStorage,
      employeeLookup,
      scopeService,
      audit,
      events,
    );
  });

  it('updates definitions with optimistic revision checks', async () => {
    const created = await service.updateDefinition(
      actor(),
      'profile.employee',
      {
        revision: 0,
        fields: [
          {
            fieldKey: 'nickname',
            label: '昵称',
            fieldType: 'text',
            required: true,
            sortOrder: 1,
          },
        ],
      },
      { traceId: 'trace-definition', ip: '127.0.0.1', userAgent: 'vitest' },
    );

    expect(created.revision).toBe(1);
    expect(created.fields?.map((field) => field.fieldKey)).toEqual(['nickname']);
    await expect(
      service.updateDefinition(actor(), 'profile.employee', { revision: 0, fields: [] }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorAccount: 'forms-user',
        action: 'forms.definition.update',
        traceId: 'trace-definition',
        ip: '127.0.0.1',
        userAgent: 'vitest',
        result: 'success',
        metadata: expect.objectContaining({ slotKey: 'profile.employee', revision: 1 }),
      }),
    );
  });

  it('creates records through Files port, snapshots employee displays, and keeps old snapshots immutable', async () => {
    await service.updateDefinition(actor(), 'profile.employee', {
      revision: 0,
      fields: [
        { fieldKey: 'nickname', label: '昵称', fieldType: 'text', required: true, sortOrder: 1 },
        { fieldKey: 'resume', label: '附件', fieldType: 'file', required: false, sortOrder: 2 },
        { fieldKey: 'owner', label: '负责人', fieldType: 'employee', required: true, sortOrder: 3 },
      ],
    });

    const record = await service.createRecord(actor(), currentUser(), {
      slotKey: 'profile.employee',
      subjectType: 'employee',
      subjectId: 'employee-1',
      definitionRevision: 1,
      values: [
        { fieldKey: 'nickname', value: 'Alice' },
        { fieldKey: 'resume', value: ['file-1'] },
        { fieldKey: 'owner', value: ['employee-1'] },
      ],
    });

    expect(fileStorage.attachFiles).toHaveBeenCalledWith(
      expect.objectContaining({ enterpriseId: 'ent-default', userId: 'user-1' }),
      {
        fileIds: ['file-1'],
        ownerModule: 'forms',
        referenceType: 'form_record',
        referenceId: record.id,
      },
      expect.objectContaining({ kind: 'unit-of-work' }),
    );
    expect(record.values).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fieldKey: 'nickname',
          fieldLabelSnapshot: '昵称',
          value: 'Alice',
        }),
        expect.objectContaining({
          fieldKey: 'owner',
          displaySnapshot: [expect.objectContaining({ name: 'Alice', departmentName: '研发部' })],
        }),
      ]),
    );

    await service.updateDefinition(actor(), 'profile.employee', {
      revision: 1,
      fields: [
        { fieldKey: 'nickname', label: '新昵称', fieldType: 'text', required: true, sortOrder: 1 },
      ],
    });
    await expect(service.getRecord(actor(), record.id)).resolves.toEqual(
      expect.objectContaining({
        values: expect.arrayContaining([
          expect.objectContaining({ fieldKey: 'nickname', fieldLabelSnapshot: '昵称' }),
        ]),
      }),
    );
  });

  it('uses singleton cardinality for profile.employee records', async () => {
    await service.updateDefinition(actor(), 'profile.employee', {
      revision: 0,
      fields: [
        { fieldKey: 'nickname', label: '昵称', fieldType: 'text', required: true, sortOrder: 1 },
      ],
    });
    const first = await service.createRecord(actor(), currentUser(), {
      slotKey: 'profile.employee',
      subjectType: 'employee',
      subjectId: 'employee-1',
      definitionRevision: 1,
      values: [{ fieldKey: 'nickname', value: 'first' }],
    });
    const second = await service.createRecord(actor(), currentUser(), {
      slotKey: 'profile.employee',
      subjectType: 'employee',
      subjectId: 'employee-1',
      definitionRevision: 1,
      values: [{ fieldKey: 'nickname', value: 'second' }],
    });

    expect(second.id).toBe(first.id);
    expect(formsRepository.records).toHaveLength(1);
    expect(second.values).toEqual([
      expect.objectContaining({ fieldKey: 'nickname', value: 'second' }),
    ]);
  });

  it('reads and upserts profile.employee records by authorized subject with create/update semantics', async () => {
    await service.updateDefinition(actor(), 'profile.employee', {
      revision: 0,
      fields: [
        { fieldKey: 'nickname', label: '昵称', fieldType: 'text', required: true, sortOrder: 1 },
      ],
    });
    vi.mocked(events.publish).mockClear();
    vi.mocked(audit.record).mockClear();

    const created = await service.upsertRecordBySubject(
      actor(),
      currentUser(),
      {
        slotKey: 'profile.employee',
        subjectType: 'employee',
        subjectId: 'employee-1',
        definitionRevision: 1,
        values: [{ fieldKey: 'nickname', value: 'first' }],
      },
      { traceId: 'trace-upsert' },
    );
    const updated = await service.upsertRecordBySubject(actor(), currentUser(), {
      slotKey: 'profile.employee',
      subjectType: 'employee',
      subjectId: 'employee-1',
      definitionRevision: 1,
      values: [{ fieldKey: 'nickname', value: 'second' }],
    });

    expect(updated.id).toBe(created.id);
    expect(formsRepository.records).toHaveLength(1);
    await expect(
      service.getRecordBySubject(actor(), currentUser(), {
        slotKey: 'profile.employee',
        subjectType: 'employee',
        subjectId: 'employee-1',
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        id: created.id,
        values: [expect.objectContaining({ fieldKey: 'nickname', value: 'second' })],
      }),
    );
    expect(scopeService.resolveScope).toHaveBeenCalledWith(currentUser(), 'profile');
    expect(scopeService.matchesScope).toHaveBeenCalledWith(
      { id: 'employee-1', enterpriseId: 'ent-default', departmentId: 'dept-1' },
      expect.objectContaining({ kind: 'company' }),
    );
    expect(events.publish).toHaveBeenCalledTimes(1);
    expect(events.publish).toHaveBeenCalledWith({
      type: 'forms.record.created',
      source: 'forms.api',
      traceId: 'trace-upsert',
      payload: expect.objectContaining({
        enterpriseId: 'ent-default',
        slotKey: 'profile.employee',
        recordId: created.id,
        subjectType: 'employee',
        subjectId: 'employee-1',
        submittedBy: 'user-1',
      }),
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'forms.record.create',
        resourceId: created.id,
        traceId: 'trace-upsert',
        metadata: expect.objectContaining({
          slotKey: 'profile.employee',
          subjectType: 'employee',
          subjectId: 'employee-1',
          fieldKeys: ['nickname'],
        }),
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'forms.record.update',
        resourceId: created.id,
        metadata: expect.objectContaining({
          slotKey: 'profile.employee',
          recordId: created.id,
          subjectType: 'employee',
          subjectId: 'employee-1',
          revision: 1,
          fieldKeys: ['nickname'],
        }),
      }),
    );
  });

  it('hides profile.employee subject records when scope denies access', async () => {
    await service.updateDefinition(actor(), 'profile.employee', {
      revision: 0,
      fields: [
        { fieldKey: 'nickname', label: '昵称', fieldType: 'text', required: true, sortOrder: 1 },
      ],
    });
    vi.mocked(audit.record).mockClear();
    vi.mocked(scopeService.matchesScope).mockReturnValue(false);

    await expect(
      service.upsertRecordBySubject(actor(), currentUser(), {
        slotKey: 'profile.employee',
        subjectType: 'employee',
        subjectId: 'employee-1',
        definitionRevision: 1,
        values: [{ fieldKey: 'nickname', value: 'first' }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.getRecordBySubject(actor(), currentUser(), {
        slotKey: 'profile.employee',
        subjectType: 'employee',
        subjectId: 'employee-1',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(formsRepository.records).toHaveLength(0);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'forms.record.upsert',
        result: 'failure',
        metadata: {
          slotKey: 'profile.employee',
          subjectType: 'employee',
          subjectId: 'employee-1',
          reason: 'not_found_or_out_of_scope',
        },
      }),
    );
  });

  it('audits rejected subject upserts without leaking values', async () => {
    await service.updateDefinition(actor(), 'profile.employee', {
      revision: 0,
      fields: [
        { fieldKey: 'nickname', label: '昵称', fieldType: 'text', required: true, sortOrder: 1 },
      ],
    });
    vi.mocked(audit.record).mockClear();

    await expect(
      service.upsertRecordBySubject(
        actor([formsPermissions.recordView]),
        currentUser(),
        {
          slotKey: 'profile.employee',
          subjectType: 'employee',
          subjectId: 'employee-1',
          definitionRevision: 1,
          values: [{ fieldKey: 'nickname', value: 'secret' }],
        },
        { traceId: 'trace-permission-denied' },
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'forms.record.upsert',
        result: 'failure',
        traceId: 'trace-permission-denied',
        metadata: {
          slotKey: 'profile.employee',
          subjectType: 'employee',
          subjectId: 'employee-1',
          reason: 'permission_denied',
        },
      }),
    );
    expect(audit.record).not.toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({ values: expect.anything() }),
      }),
    );

    vi.mocked(audit.record).mockClear();
    await expect(
      service.upsertRecordBySubject(actor(), currentUser(), {
        slotKey: 'profile.employee',
        subjectType: 'employee',
        subjectId: 'employee-1',
        definitionRevision: 0,
        values: [{ fieldKey: 'nickname', value: 'secret' }],
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'forms.record.upsert',
        result: 'failure',
        metadata: expect.objectContaining({
          reason: 'definition_revision_conflict',
          subjectId: 'employee-1',
        }),
      }),
    );

    vi.mocked(audit.record).mockClear();
    await expect(
      service.upsertRecordBySubject(actor(), currentUser(), {
        slotKey: 'profile.employee',
        subjectType: 'employee',
        subjectId: 'employee-1',
        definitionRevision: 1,
        values: [{ fieldKey: 'unknown', value: 'secret' }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'forms.record.upsert',
        result: 'failure',
        metadata: expect.objectContaining({
          reason: 'record_validation_failed',
          subjectId: 'employee-1',
        }),
      }),
    );
  });

  it('bounds rejected upsert failure audit metadata from route parameters', async () => {
    const longSubjectId = 'employee-'.padEnd(180, 'x');

    await expect(
      service.upsertRecordBySubject(actor([formsPermissions.recordView]), currentUser(), {
        slotKey: 'profile.employee',
        subjectType: 'employee',
        subjectId: longSubjectId,
        definitionRevision: 1,
        values: [{ fieldKey: 'nickname', value: 'secret' }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'forms.record.upsert',
        result: 'failure',
        metadata: expect.objectContaining({
          subjectId: longSubjectId.slice(0, 128),
          reason: 'permission_denied',
        }),
      }),
    );
    expect(audit.record).not.toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({ subjectId: longSubjectId }),
      }),
    );
  });

  it('preserves business errors when rejected upsert failure audit fails', async () => {
    await service.updateDefinition(actor(), 'profile.employee', {
      revision: 0,
      fields: [
        { fieldKey: 'nickname', label: '昵称', fieldType: 'text', required: true, sortOrder: 1 },
      ],
    });
    vi.mocked(scopeService.matchesScope).mockReturnValue(false);
    vi.mocked(audit.record).mockRejectedValueOnce(new Error('audit down'));

    await expect(
      service.upsertRecordBySubject(actor(), currentUser(), {
        slotKey: 'profile.employee',
        subjectType: 'employee',
        subjectId: 'employee-1',
        definitionRevision: 1,
        values: [{ fieldKey: 'nickname', value: 'first' }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('authorizes append record creation by the slot data type and subject', async () => {
    await service.updateDefinition(actor(), 'presence.status.business_trip', {
      revision: 0,
      fields: [
        {
          fieldKey: 'destination',
          label: '目的地',
          fieldType: 'text',
          required: true,
          sortOrder: 1,
        },
      ],
    });

    const created = await service.createRecord(actor(), currentUser(), {
      slotKey: 'presence.status.business_trip',
      subjectType: 'employee',
      subjectId: 'employee-1',
      definitionRevision: 1,
      values: [{ fieldKey: 'destination', value: '上海' }],
    });

    expect(created.subjectId).toBe('employee-1');
    expect(scopeService.resolveScope).toHaveBeenCalledWith(currentUser(), 'presence');

    await expect(
      service.createRecord(actor(), currentUser(), {
        slotKey: 'presence.status.business_trip',
        subjectType: 'employee',
        subjectId: 'missing-employee',
        definitionRevision: 1,
        values: [{ fieldKey: 'destination', value: '广州' }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      service.createRecord(actor([formsPermissions.recordView]), currentUser(), {
        slotKey: 'presence.status.business_trip',
        subjectType: 'employee',
        subjectId: 'employee-1',
        definitionRevision: 1,
        values: [{ fieldKey: 'destination', value: '杭州' }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      service.createRecord(actor(), currentUser(), {
        slotKey: 'presence.status.business_trip',
        subjectType: 'employee',
        subjectId: 'employee-1',
        definitionRevision: 0,
        values: [{ fieldKey: 'destination', value: '成都' }],
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    vi.mocked(scopeService.matchesScope).mockReturnValue(false);
    await expect(
      service.createRecord(actor(), currentUser(), {
        slotKey: 'presence.status.business_trip',
        subjectType: 'employee',
        subjectId: 'employee-1',
        definitionRevision: 1,
        values: [{ fieldKey: 'destination', value: '北京' }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      service.createRecord(actor(), currentUser(), {
        slotKey: 'presence.status.business_trip',
        subjectType: 'department',
        subjectId: 'employee-1',
        definitionRevision: 1,
        values: [{ fieldKey: 'destination', value: '深圳' }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('uses profile scope when creating profile family records', async () => {
    await service.updateDefinition(actor(), 'profile.employee', {
      revision: 0,
      fields: [],
    });

    await service.createRecord(actor(), currentUser(), {
      slotKey: 'profile.employee',
      subjectType: 'employee',
      subjectId: 'employee-1',
      definitionRevision: 1,
      values: [],
    });

    expect(scopeService.resolveScope).toHaveBeenCalledWith(currentUser(), 'profile');
  });

  it('reads records by id through permission and slot data-scope gates', async () => {
    await service.updateDefinition(actor(), 'presence.status.business_trip', {
      revision: 0,
      fields: [
        {
          fieldKey: 'destination',
          label: '目的地',
          fieldType: 'text',
          required: true,
          sortOrder: 1,
        },
      ],
    });
    const created = await service.createRecord(actor(), currentUser(), {
      slotKey: 'presence.status.business_trip',
      subjectType: 'employee',
      subjectId: 'employee-1',
      definitionRevision: 1,
      values: [{ fieldKey: 'destination', value: '上海' }],
    });

    await expect(service.getRecordById(actor(), currentUser(), created.id)).resolves.toEqual(
      expect.objectContaining({ id: created.id }),
    );
    expect(scopeService.resolveScope).toHaveBeenLastCalledWith(currentUser(), 'presence');

    await expect(
      service.getRecordById(actor([formsPermissions.recordSubmit]), currentUser(), created.id),
    ).rejects.toBeInstanceOf(NotFoundException);

    vi.mocked(scopeService.matchesScope).mockReturnValue(false);
    await expect(service.getRecordById(actor(), currentUser(), created.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      service.getRecordById(actor(), currentUser(), 'missing-record'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('attaches files to the actual singleton record id on replacement submissions', async () => {
    await service.updateDefinition(actor(), 'profile.employee', {
      revision: 0,
      fields: [
        { fieldKey: 'nickname', label: '昵称', fieldType: 'text', required: true, sortOrder: 1 },
        { fieldKey: 'resume', label: '附件', fieldType: 'file', required: false, sortOrder: 2 },
      ],
    });
    const first = await service.createRecord(actor(), currentUser(), {
      slotKey: 'profile.employee',
      subjectType: 'employee',
      subjectId: 'employee-1',
      definitionRevision: 1,
      values: [
        { fieldKey: 'nickname', value: 'first' },
        { fieldKey: 'resume', value: ['file-1'] },
      ],
    });
    const second = await service.createRecord(
      actor(),
      currentUser(),
      {
        slotKey: 'profile.employee',
        subjectType: 'employee',
        subjectId: 'employee-1',
        definitionRevision: 1,
        values: [
          { fieldKey: 'nickname', value: 'second' },
          { fieldKey: 'resume', value: ['file-2'] },
        ],
      },
      { traceId: 'trace-record', ip: '127.0.0.1', userAgent: 'vitest' },
    );

    expect(second.id).toBe(first.id);
    expect(fileStorage.attachFiles).toHaveBeenLastCalledWith(
      expect.objectContaining({ enterpriseId: 'ent-default', userId: 'user-1' }),
      {
        fileIds: ['file-2'],
        ownerModule: 'forms',
        referenceType: 'form_record',
        referenceId: first.id,
      },
      expect.objectContaining({ kind: 'unit-of-work' }),
    );
    expect(audit.record).toHaveBeenLastCalledWith(
      expect.objectContaining({
        actorAccount: 'forms-user',
        action: 'forms.record.create',
        traceId: 'trace-record',
        ip: '127.0.0.1',
        userAgent: 'vitest',
        resourceId: first.id,
      }),
    );
  });

  it('rejects invalid record values and unknown employees', async () => {
    await service.updateDefinition(actor(), 'profile.employee', {
      revision: 0,
      fields: [
        { fieldKey: 'nickname', label: '昵称', fieldType: 'text', required: true, sortOrder: 1 },
        {
          fieldKey: 'owner',
          label: '负责人',
          fieldType: 'employee',
          required: false,
          sortOrder: 2,
        },
      ],
    });

    await expect(
      service.createRecord(actor(), currentUser(), {
        slotKey: 'profile.employee',
        subjectType: 'employee',
        subjectId: 'employee-1',
        definitionRevision: 1,
        values: [],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createRecord(actor(), currentUser(), {
        slotKey: 'profile.employee',
        subjectType: 'employee',
        subjectId: 'employee-1',
        definitionRevision: 1,
        values: [
          { fieldKey: 'nickname', value: 'Alice' },
          { fieldKey: 'owner', value: ['missing'] },
        ],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('enforces definition and record input hard limits', async () => {
    await expect(
      service.updateDefinition(actor(), 'profile.employee', {
        revision: 0,
        fields: Array.from(
          { length: FORM_FIELD_LIMITS.maxFieldsPerDefinition + 1 },
          (_, index) => ({
            fieldKey: `field_${index}`,
            label: `字段 ${index}`,
            fieldType: 'text',
            required: false,
            sortOrder: index,
          }),
        ),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.updateDefinition(actor(), 'profile.employee', {
        revision: 0,
        fields: [
          {
            fieldKey: 'choice',
            label: '选择',
            fieldType: 'single_select',
            required: false,
            sortOrder: 1,
            options: Array.from(
              { length: FORM_FIELD_LIMITS.maxOptionsPerField + 1 },
              (_, index) => ({
                key: `option_${index}`,
                label: `选项 ${index}`,
              }),
            ),
          },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await service.updateDefinition(actor(), 'profile.employee', {
      revision: 0,
      fields: [
        { fieldKey: 'text', label: '短文本', fieldType: 'text', required: false, sortOrder: 1 },
        {
          fieldKey: 'textarea',
          label: '长文本',
          fieldType: 'textarea',
          required: false,
          sortOrder: 2,
        },
        { fieldKey: 'date', label: '日期', fieldType: 'date', required: false, sortOrder: 3 },
        {
          fieldKey: 'multi',
          label: '多选',
          fieldType: 'multi_select',
          required: false,
          sortOrder: 4,
          options: Array.from({ length: FORM_FIELD_LIMITS.maxOptionsPerField }, (_, index) => ({
            key: `option_${index}`,
            label: `选项 ${index}`,
          })),
        },
        { fieldKey: 'file', label: '文件', fieldType: 'file', required: false, sortOrder: 5 },
        { fieldKey: 'image', label: '图片', fieldType: 'image', required: false, sortOrder: 6 },
        {
          fieldKey: 'employee',
          label: '人员',
          fieldType: 'employee',
          required: false,
          sortOrder: 7,
        },
      ],
    });

    const oversizedCases = [
      { fieldKey: 'text', value: 'x'.repeat(FORM_FIELD_LIMITS.textMaxLength + 1) },
      { fieldKey: 'textarea', value: 'x'.repeat(FORM_FIELD_LIMITS.textareaMaxLength + 1) },
      {
        fieldKey: 'multi',
        value: Array.from(
          { length: FORM_FIELD_LIMITS.maxMultiSelectValues + 1 },
          (_, index) => `option_${index}`,
        ),
      },
      {
        fieldKey: 'file',
        value: Array.from(
          { length: FORM_FIELD_LIMITS.maxFilesPerFileField + 1 },
          (_, index) => `file_${index}`,
        ),
      },
      {
        fieldKey: 'image',
        value: Array.from(
          { length: FORM_FIELD_LIMITS.maxFilesPerFileField + 1 },
          (_, index) => `image_${index}`,
        ),
      },
      {
        fieldKey: 'employee',
        value: Array.from(
          { length: FORM_FIELD_LIMITS.maxEmployeesPerEmployeeField + 1 },
          (_, index) => `employee_${index}`,
        ),
      },
    ];

    for (const item of oversizedCases) {
      await expect(
        service.createRecord(actor(), currentUser(), {
          slotKey: 'profile.employee',
          subjectType: 'employee',
          subjectId: 'employee-1',
          definitionRevision: 1,
          values: [item],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    }

    await expect(
      service.createRecord(actor(), currentUser(), {
        slotKey: 'profile.employee',
        subjectType: 'employee',
        subjectId: 'employee-1',
        definitionRevision: 1,
        values: [{ fieldKey: 'date', value: '2026/06/06' }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createRecord(actor(), currentUser(), {
        slotKey: 'profile.employee',
        subjectType: 'employee',
        subjectId: 'employee-1',
        definitionRevision: 1,
        values: [{ fieldKey: 'date', value: '2026-02-30' }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.createRecord(actor(), currentUser(), {
        slotKey: 'profile.employee',
        subjectType: 'employee',
        subjectId: 'employee-1',
        definitionRevision: 1,
        values: [
          { fieldKey: 'text', value: 'x'.repeat(FORM_FIELD_LIMITS.maxRecordValuesJsonBytes) },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  describe('getViewableRecordsByIds', () => {
    interface SeedValue {
      fieldKey: string;
      value: unknown;
      label?: string;
      fieldType?: FormFieldType;
      sortOrder?: number;
      displaySnapshot?: unknown;
    }

    async function seedRecord(input: {
      id?: string;
      slotKey: string;
      subjectId: string;
      values?: SeedValue[];
      enterpriseId?: string;
      subjectType?: string;
    }): Promise<string> {
      const enterpriseId = input.enterpriseId ?? 'ent-default';
      const slotKey = input.slotKey as never;
      let definition = await formsRepository.findDefinitionBySlotKey(enterpriseId, slotKey);
      if (!definition) {
        definition = await formsRepository.createDefinition({
          enterpriseId,
          slotKey,
          ownerModule: 'presence',
          createdBy: 'user-1',
        });
      }
      const record = await formsRepository.createRecord({
        id: input.id,
        enterpriseId,
        definitionId: definition.id,
        slotKey,
        definitionRevision: definition.revision,
        subjectType: input.subjectType ?? 'employee',
        subjectId: input.subjectId,
        submittedBy: 'user-1',
      });
      for (const [index, value] of (input.values ?? []).entries()) {
        await formsRepository.createRecordValue({
          enterpriseId,
          recordId: record.id,
          fieldKey: value.fieldKey,
          fieldLabelSnapshot: value.label ?? value.fieldKey,
          fieldTypeSnapshot: value.fieldType ?? 'text',
          value: value.value,
          displaySnapshot: value.displaySnapshot,
          sortOrderSnapshot: value.sortOrder ?? index + 1,
        });
      }
      return record.id;
    }

    function useEmployees(entries: Array<{ id: string; departmentId: string }>): void {
      vi.mocked(employeeLookup.listEmployeesByIds).mockImplementation(async (_enterpriseId, ids) =>
        ids
          .filter((id) => entries.some((entry) => entry.id === id))
          .map((id) => {
            const entry = entries.find((candidate) => candidate.id === id)!;
            return {
              id,
              employeeNo: `E-${id}`,
              name: `Name ${id}`,
              departmentId: entry.departmentId,
              departmentName: entry.departmentId,
            };
          }),
      );
    }

    function valuesBytes(record: FormRecordDto): number {
      return Buffer.byteLength(JSON.stringify(record.values ?? []), 'utf8');
    }

    it('returns 404 when the actor lacks forms:record:view, before reading any metadata', async () => {
      const id = await seedRecord({
        slotKey: 'presence.status.leave',
        subjectId: 'employee-1',
        values: [{ fieldKey: 'note', value: 'secret' }],
      });
      const metadataSpy = vi.spyOn(formsRepository, 'findRecordsByIds');

      await expect(
        service.getViewableRecordsByIds(
          actor([formsPermissions.recordSubmit]),
          currentUser(),
          [id],
          { maxPayloadBytes: 10_000 },
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(metadataSpy).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
      expect(events.publish).not.toHaveBeenCalled();
    });

    it('returns empty for empty or non-UUID record id lists without touching the repository', async () => {
      const metadataSpy = vi.spyOn(formsRepository, 'findRecordsByIds');

      await expect(
        service.getViewableRecordsByIds(actor(), currentUser(), [], { maxPayloadBytes: 100 }),
      ).resolves.toEqual({ records: [], usedBytes: 0, budgetExceeded: false });
      await expect(
        service.getViewableRecordsByIds(actor(), currentUser(), ['not-a-uuid', '123'], {
          maxPayloadBytes: 100,
        }),
      ).resolves.toEqual({ records: [], usedBytes: 0, budgetExceeded: false });
      expect(metadataSpy).not.toHaveBeenCalled();
    });

    it('normalizes uppercase UUID record ids before dedupe and lookup', async () => {
      const recordId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
      await expect(
        seedRecord({
          id: recordId,
          slotKey: 'presence.status.leave',
          subjectId: 'employee-1',
          values: [{ fieldKey: 'note', value: 'uppercase-id' }],
        }),
      ).resolves.toBe(recordId);
      useEmployees([{ id: 'employee-1', departmentId: 'dept-1' }]);
      vi.mocked(scopeService.matchesScope).mockReturnValue(true);
      const metadataSpy = vi.spyOn(formsRepository, 'findRecordsByIds');
      const chunkSpy = vi.spyOn(formsRepository, 'findRecordsWithValuesByIds');

      const result = await service.getViewableRecordsByIds(
        actor(),
        currentUser(),
        [recordId.toUpperCase(), recordId],
        { maxPayloadBytes: 10_000 },
      );

      expect(result.records.map((record) => record.id)).toEqual([recordId]);
      expect(result.records[0].values).toEqual([
        expect.objectContaining({ fieldKey: 'note', value: 'uppercase-id' }),
      ]);
      expect(result.budgetExceeded).toBe(false);
      expect(metadataSpy).toHaveBeenCalledTimes(1);
      expect(metadataSpy).toHaveBeenCalledWith('ent-default', [recordId]);
      expect(chunkSpy).toHaveBeenCalledTimes(1);
      expect(chunkSpy).toHaveBeenCalledWith('ent-default', [recordId]);
    });

    it('filters missing, cross-enterprise, unknown-slot, subject-type, and out-of-scope records per data type', async () => {
      const profileForEmployeeTwo = await seedRecord({
        slotKey: 'profile.employee',
        subjectId: 'employee-2',
        values: [{ fieldKey: 'nickname', value: 'P2' }],
      });
      const presenceForEmployeeTwo = await seedRecord({
        slotKey: 'presence.status.leave',
        subjectId: 'employee-2',
        values: [{ fieldKey: 'note', value: 'X2' }],
      });
      const presenceForEmployeeOne = await seedRecord({
        slotKey: 'presence.status.leave',
        subjectId: 'employee-1',
        values: [{ fieldKey: 'note', value: 'X1' }],
      });
      const unknownSlot = await seedRecord({
        slotKey: 'unknown.slot',
        subjectId: 'employee-1',
        values: [{ fieldKey: 'note', value: 'unknown' }],
      });
      const typeMismatch = await seedRecord({
        slotKey: 'presence.status.leave',
        subjectId: 'employee-9',
        subjectType: 'department',
        values: [{ fieldKey: 'note', value: 'mismatch' }],
      });
      const otherEnterprise = await seedRecord({
        slotKey: 'presence.status.leave',
        subjectId: 'employee-1',
        enterpriseId: 'ent-other',
        values: [{ fieldKey: 'note', value: 'other-enterprise' }],
      });
      const missing = '00000000-0000-4000-8000-000000000000';
      useEmployees([
        { id: 'employee-1', departmentId: 'dept-1' },
        { id: 'employee-2', departmentId: 'dept-2' },
      ]);
      vi.mocked(scopeService.resolveScope).mockImplementation(async (user, dataType) => ({
        kind: dataType === 'profile' ? 'company' : 'self',
        userId: user.id,
        enterpriseId: user.enterpriseId,
        departmentIds: [],
        degradedFromCustom: false,
      }));
      vi.mocked(scopeService.matchesScope).mockImplementation(
        (subject, scope) => scope.kind === 'company' || subject.id === 'employee-1',
      );
      const inputIds = [
        profileForEmployeeTwo,
        presenceForEmployeeTwo,
        presenceForEmployeeOne,
        unknownSlot,
        typeMismatch,
        otherEnterprise,
        'not-a-uuid',
        missing,
      ];

      const result = await service.getViewableRecordsByIds(actor(), currentUser(), inputIds, {
        maxPayloadBytes: 10_000,
      });

      expect(result.records.map((record) => record.id)).toEqual([
        profileForEmployeeTwo,
        presenceForEmployeeOne,
      ]);
      expect(result.usedBytes).toBe(result.records.reduce((sum, record) => sum + valuesBytes(record), 0));
      expect(result.budgetExceeded).toBe(false);
      expect(result.records.find((record) => record.id === presenceForEmployeeOne)?.values).toEqual([
        expect.objectContaining({ fieldKey: 'note', value: 'X1' }),
      ]);

      const resolvedDataTypes = vi
        .mocked(scopeService.resolveScope)
        .mock.calls.map(([, dataType]) => dataType);
      expect(resolvedDataTypes.sort()).toEqual(['presence', 'profile']);
      expect(scopeService.resolveScope).toHaveBeenCalledTimes(2);
      expect(employeeLookup.listEmployeesByIds).toHaveBeenCalledTimes(1);
      expect(employeeLookup.listEmployeesByIds).toHaveBeenCalledWith('ent-default', [
        'employee-2',
        'employee-1',
      ]);
      expect(scopeService.matchesScope).toHaveBeenCalledWith(
        { id: 'employee-2', enterpriseId: 'ent-default', departmentId: 'dept-2' },
        expect.objectContaining({ kind: 'company' }),
      );
      expect(scopeService.matchesScope).toHaveBeenCalledWith(
        { id: 'employee-2', enterpriseId: 'ent-default', departmentId: 'dept-2' },
        expect.objectContaining({ kind: 'self' }),
      );
      expect(audit.record).not.toHaveBeenCalled();
      expect(events.publish).not.toHaveBeenCalled();
    });

    it('uses the realtime department from employeeLookup rather than any record snapshot', async () => {
      const recordId = await seedRecord({
        slotKey: 'presence.status.leave',
        subjectId: 'employee-2',
        values: [{ fieldKey: 'note', value: 'X2' }],
      });
      vi.mocked(scopeService.resolveScope).mockResolvedValue({
        kind: 'department',
        userId: 'user-1',
        enterpriseId: 'ent-default',
        departmentId: 'dept-1',
        departmentIds: ['dept-1'],
        degradedFromCustom: false,
      });
      vi.mocked(scopeService.matchesScope).mockImplementation(
        (subject, scope) =>
          scope.kind === 'department' && (scope.departmentIds ?? []).includes(subject.departmentId ?? ''),
      );

      useEmployees([{ id: 'employee-2', departmentId: 'dept-1' }]);
      const allowed = await service.getViewableRecordsByIds(actor(), currentUser(), [recordId], {
        maxPayloadBytes: 10_000,
      });
      expect(allowed.records.map((record) => record.id)).toEqual([recordId]);
      expect(scopeService.matchesScope).toHaveBeenCalledWith(
        { id: 'employee-2', enterpriseId: 'ent-default', departmentId: 'dept-1' },
        expect.objectContaining({ kind: 'department' }),
      );

      useEmployees([{ id: 'employee-2', departmentId: 'dept-2' }]);
      const denied = await service.getViewableRecordsByIds(actor(), currentUser(), [recordId], {
        maxPayloadBytes: 10_000,
      });
      expect(denied).toEqual({ records: [], usedBytes: 0, budgetExceeded: false });
    });

    it('authorizes on metadata first, then reads values serially in <=16 authorized chunks', async () => {
      const authorizedIds: string[] = [];
      for (let index = 0; index < 20; index += 1) {
        authorizedIds.push(
          await seedRecord({
            slotKey: 'presence.status.leave',
            subjectId: 'employee-1',
            values: [{ fieldKey: `field_${index}`, value: `value-${index}` }],
          }),
        );
      }
      const unauthorizedIds: string[] = [];
      for (let index = 0; index < 3; index += 1) {
        unauthorizedIds.push(
          await seedRecord({
            slotKey: 'presence.status.leave',
            subjectId: 'employee-2',
            values: [{ fieldKey: `secret_${index}`, value: `secret-${index}` }],
          }),
        );
      }
      useEmployees([
        { id: 'employee-1', departmentId: 'dept-1' },
        { id: 'employee-2', departmentId: 'dept-2' },
      ]);
      vi.mocked(scopeService.resolveScope).mockResolvedValue({
        kind: 'self',
        userId: 'user-1',
        enterpriseId: 'ent-default',
        departmentIds: [],
        degradedFromCustom: false,
      });
      vi.mocked(scopeService.matchesScope).mockImplementation(
        (subject) => subject.id === 'employee-1',
      );

      const metadataSpy = vi.spyOn(formsRepository, 'findRecordsByIds');
      const singleValueSpy = vi.spyOn(formsRepository, 'findRecordWithValues');
      const listValuesSpy = vi.spyOn(formsRepository, 'listValuesByRecordId');
      const originalBatch = formsRepository.findRecordsWithValuesByIds.bind(formsRepository);
      const chunkCalls: string[][] = [];
      let inFlight = 0;
      let maxInFlight = 0;
      vi.spyOn(formsRepository, 'findRecordsWithValuesByIds').mockImplementation(
        async (enterpriseId, ids) => {
          chunkCalls.push([...ids]);
          inFlight += 1;
          maxInFlight = Math.max(maxInFlight, inFlight);
          await new Promise((resolve) => setTimeout(resolve, 1));
          try {
            return await originalBatch(enterpriseId, ids);
          } finally {
            inFlight -= 1;
          }
        },
      );

      const inputIds = [
        authorizedIds[0],
        unauthorizedIds[0],
        ...authorizedIds.slice(1, 10),
        unauthorizedIds[1],
        ...authorizedIds.slice(10),
        unauthorizedIds[2],
      ];
      const result = await service.getViewableRecordsByIds(actor(), currentUser(), inputIds, {
        maxPayloadBytes: 10_000_000,
      });

      expect(result.records.map((record) => record.id)).toEqual(authorizedIds);
      expect(result.budgetExceeded).toBe(false);
      expect(result.usedBytes).toBe(
        authorizedIds.reduce((sum, id) => sum + valuesBytes(result.records.find((record) => record.id === id)!), 0),
      );
      expect(metadataSpy).toHaveBeenCalledTimes(1);
      expect(metadataSpy).toHaveBeenCalledWith('ent-default', expect.arrayContaining(authorizedIds));
      expect(metadataSpy.mock.calls[0][1]).toHaveLength(23);
      expect(chunkCalls).toEqual([authorizedIds.slice(0, 16), authorizedIds.slice(16)]);
      expect(chunkCalls.flat().every((id) => authorizedIds.includes(id))).toBe(true);
      expect(maxInFlight).toBe(1);
      expect(singleValueSpy).not.toHaveBeenCalled();
      expect(listValuesSpy).not.toHaveBeenCalled();
      expect(employeeLookup.listEmployeesByIds).toHaveBeenCalledTimes(1);
      expect(scopeService.resolveScope).toHaveBeenCalledTimes(1);
    });

    it('charges the exact stored values JSON size and allows exactly the payload budget', async () => {
      const recordId = await seedRecord({
        slotKey: 'presence.status.leave',
        subjectId: 'employee-1',
        values: [
          {
            fieldKey: 'note',
            label: '说明',
            fieldType: 'textarea',
            value: '字'.repeat(20_000),
          },
        ],
      });
      useEmployees([{ id: 'employee-1', departmentId: 'dept-1' }]);
      vi.mocked(scopeService.matchesScope).mockReturnValue(true);
      const stored = await formsRepository.findRecordWithValues('ent-default', recordId);
      const size = valuesBytes(stored!);
      expect(size).toBeGreaterThan(60_000);

      await expect(
        service.getViewableRecordsByIds(actor(), currentUser(), [recordId], {
          maxPayloadBytes: size,
        }),
      ).resolves.toEqual({
        records: [expect.objectContaining({ id: recordId })],
        usedBytes: size,
        budgetExceeded: false,
      });

      await expect(
        service.getViewableRecordsByIds(actor(), currentUser(), [recordId], {
          maxPayloadBytes: size - 1,
        }),
      ).resolves.toEqual({ records: [], usedBytes: 0, budgetExceeded: true });

      await expect(
        service.getViewableRecordsByIds(actor(), currentUser(), [recordId], {
          maxPayloadBytes: 0,
        }),
      ).resolves.toEqual({ records: [], usedBytes: 0, budgetExceeded: true });
    });

    it('stops after a full chunk when budget is exhausted and mid-chunk when a record would cross it', async () => {
      const ids: string[] = [];
      for (let index = 0; index < 17; index += 1) {
        ids.push(
          await seedRecord({
            slotKey: 'presence.status.leave',
            subjectId: 'employee-1',
            values: [{ fieldKey: `field_${index}`, value: `value-${index}` }],
          }),
        );
      }
      useEmployees([{ id: 'employee-1', departmentId: 'dept-1' }]);
      vi.mocked(scopeService.matchesScope).mockReturnValue(true);
      const sizes: number[] = [];
      for (const id of ids) {
        sizes.push(valuesBytes((await formsRepository.findRecordWithValues('ent-default', id))!));
      }
      const firstChunkBytes = sizes.slice(0, 16).reduce((sum, size) => sum + size, 0);
      const totalBytes = sizes.reduce((sum, size) => sum + size, 0);
      const originalBatch = formsRepository.findRecordsWithValuesByIds.bind(formsRepository);
      const chunkCalls: string[][] = [];
      vi.spyOn(formsRepository, 'findRecordsWithValuesByIds').mockImplementation(
        async (enterpriseId, chunkIds) => {
          chunkCalls.push([...chunkIds]);
          return originalBatch(enterpriseId, chunkIds);
        },
      );

      const fullChunk = await service.getViewableRecordsByIds(actor(), currentUser(), ids, {
        maxPayloadBytes: firstChunkBytes,
      });
      expect(fullChunk.records.map((record) => record.id)).toEqual(ids.slice(0, 16));
      expect(fullChunk.usedBytes).toBe(firstChunkBytes);
      expect(fullChunk.budgetExceeded).toBe(true);
      expect(chunkCalls).toHaveLength(1);

      chunkCalls.length = 0;
      const crossingBudget = firstChunkBytes - sizes[15] + 1;
      const midChunk = await service.getViewableRecordsByIds(actor(), currentUser(), ids, {
        maxPayloadBytes: crossingBudget,
      });
      expect(midChunk.records.map((record) => record.id)).toEqual(ids.slice(0, 15));
      expect(midChunk.usedBytes).toBe(sizes.slice(0, 15).reduce((sum, size) => sum + size, 0));
      expect(midChunk.budgetExceeded).toBe(true);
      expect(chunkCalls).toHaveLength(1);

      chunkCalls.length = 0;
      const exact = await service.getViewableRecordsByIds(actor(), currentUser(), ids, {
        maxPayloadBytes: totalBytes,
      });
      expect(exact.records.map((record) => record.id)).toEqual(ids);
      expect(exact.usedBytes).toBe(totalBytes);
      expect(exact.budgetExceeded).toBe(false);
      expect(chunkCalls.map((chunk) => chunk.length)).toEqual([16, 1]);
    });

    it('returns a record with empty values and charges the empty values JSON bytes', async () => {
      const recordId = await seedRecord({
        slotKey: 'presence.status.leave',
        subjectId: 'employee-1',
      });
      useEmployees([{ id: 'employee-1', departmentId: 'dept-1' }]);
      vi.mocked(scopeService.matchesScope).mockReturnValue(true);

      await expect(
        service.getViewableRecordsByIds(actor(), currentUser(), [recordId], {
          maxPayloadBytes: 2,
        }),
      ).resolves.toEqual({
        records: [expect.objectContaining({ id: recordId, values: [] })],
        usedBytes: 2,
        budgetExceeded: false,
      });
    });
  });
});

function actor(
  permissionCodes: string[] = [formsPermissions.recordSubmit, formsPermissions.recordView],
): FormActorContext {
  return {
    enterpriseId: 'ent-default',
    userId: 'user-1',
    account: 'forms-user',
    permissionCodes,
  };
}

function currentUser(): CurrentUserDto {
  return {
    id: 'user-1',
    account: 'forms-user',
    employeeNo: 'E001',
    name: 'Forms User',
    enterpriseId: 'ent-default',
    departmentId: 'dept-1',
    departmentName: '研发部',
    roles: ['admin'],
    permissions: [],
    dataScopes: {
      profile: ['company'],
      presence: ['self'],
      report: ['self'],
    },
    mustChangePassword: false,
  };
}

function eventBus(): EventBus {
  return {
    publish: vi.fn(async (event) => ({
      ...event,
      id: 'event-id',
      occurredAt: '2026-06-05T00:00:00.000Z',
    })),
    subscribe: vi.fn(() => () => undefined),
  };
}
