import { describe, expect, it } from 'vitest';
import { InMemoryPresenceRepository } from './in-memory-presence.repository';
import type { PresenceRepositoryActorContext } from './presence.repository';

const ACTOR: PresenceRepositoryActorContext = {
  enterpriseId: 'ent-1',
  userId: 'user-1',
  employeeNo: 'EMP1',
  userName: '张三',
  departmentId: 'dept-1',
  departmentName: '研发部',
};

const OTHER_USER_ACTOR: PresenceRepositoryActorContext = {
  ...ACTOR,
  userId: 'user-2',
  employeeNo: 'EMP2',
  userName: '李四',
  departmentId: 'dept-2',
  departmentName: '产品部',
};

function textBytes(record: object): number {
  return Object.values(record).reduce(
    (total, value) => total + (typeof value === 'string' ? Buffer.byteLength(value, 'utf8') : 0),
    0,
  );
}

describe('InMemoryPresenceRepository', () => {
  it('returns active records filtered by enterprise, time window, and scope', async () => {
    const repo = new InMemoryPresenceRepository();
    await repo.createRecord(
      {
        status: 'business_trip',
        startAt: '2026-05-25T08:00:00.000Z',
        endAt: '2026-05-25T18:00:00.000Z',
      },
      ACTOR,
    );
    await repo.createRecord(
      { status: 'leave', startAt: '2026-05-25T00:00:00.000Z' },
      OTHER_USER_ACTOR,
    );
    await repo.createRecord(
      { status: 'out', startAt: '2026-05-30T08:00:00.000Z', endAt: '2026-05-30T18:00:00.000Z' },
      ACTOR,
    );

    const active = await repo.listActiveRecords({
      enterpriseId: 'ent-1',
      at: '2026-05-25T12:00:00.000Z',
    });

    expect(active).toHaveLength(2);
    expect(active.map((record) => record.userId).sort()).toEqual(['user-1', 'user-2']);
  });

  it('filters active records by departmentIds and status', async () => {
    const repo = new InMemoryPresenceRepository();
    await repo.createRecord(
      {
        status: 'business_trip',
        startAt: '2026-05-25T08:00:00.000Z',
        endAt: '2026-05-25T18:00:00.000Z',
      },
      ACTOR,
    );
    await repo.createRecord(
      { status: 'leave', startAt: '2026-05-25T08:00:00.000Z' },
      OTHER_USER_ACTOR,
    );

    const byDepartment = await repo.listActiveRecords({
      enterpriseId: 'ent-1',
      at: '2026-05-25T12:00:00.000Z',
      departmentIds: ['dept-1'],
    });
    expect(byDepartment.map((record) => record.userId)).toEqual(['user-1']);

    const byStatus = await repo.listActiveRecords({
      enterpriseId: 'ent-1',
      at: '2026-05-25T12:00:00.000Z',
      status: 'leave',
    });
    expect(byStatus.map((record) => record.userId)).toEqual(['user-2']);
  });

  it('excludes cancelled records and records that ended on or before query time', async () => {
    const repo = new InMemoryPresenceRepository();
    const created = await repo.createRecord(
      {
        status: 'business_trip',
        startAt: '2026-05-25T08:00:00.000Z',
        endAt: '2026-05-25T18:00:00.000Z',
      },
      ACTOR,
    );
    await repo.cancelRecord({
      recordId: created.id,
      actorUserId: ACTOR.userId,
      cancelledAt: '2026-05-25T09:00:00.000Z',
    });

    const active = await repo.listActiveRecords({
      enterpriseId: 'ent-1',
      at: '2026-05-25T12:00:00.000Z',
    });

    expect(active).toEqual([]);
  });

  it('returns user records sorted by start desc including cancelled ones', async () => {
    const repo = new InMemoryPresenceRepository();
    await repo.createRecord(
      {
        status: 'business_trip',
        startAt: '2026-05-20T00:00:00.000Z',
        endAt: '2026-05-20T08:00:00.000Z',
      },
      ACTOR,
    );
    const second = await repo.createRecord(
      { status: 'leave', startAt: '2026-05-25T00:00:00.000Z' },
      ACTOR,
    );
    await repo.cancelRecord({
      recordId: second.id,
      actorUserId: ACTOR.userId,
      cancelledAt: '2026-05-25T01:00:00.000Z',
    });

    const records = await repo.listUserRecords('ent-1', 'user-1');
    expect(records).toHaveLength(2);
    expect(records[0].startAt).toBe('2026-05-25T00:00:00.000Z');
    expect(records[0].cancelledAt).toBe('2026-05-25T01:00:00.000Z');
  });

  it('cancelRecord returns undefined for unknown or already-cancelled records', async () => {
    const repo = new InMemoryPresenceRepository();
    const created = await repo.createRecord(
      { status: 'business_trip', startAt: '2026-05-25T08:00:00.000Z' },
      ACTOR,
    );
    const firstCancel = await repo.cancelRecord({
      recordId: created.id,
      actorUserId: ACTOR.userId,
      cancelledAt: '2026-05-25T09:00:00.000Z',
    });
    expect(firstCancel?.cancelledAt).toBe('2026-05-25T09:00:00.000Z');

    const secondCancel = await repo.cancelRecord({
      recordId: created.id,
      actorUserId: ACTOR.userId,
      cancelledAt: '2026-05-25T10:00:00.000Z',
    });
    expect(secondCancel).toBeUndefined();

    const unknown = await repo.cancelRecord({
      recordId: '00000000-0000-0000-0000-000000000000',
      actorUserId: ACTOR.userId,
      cancelledAt: '2026-05-25T09:00:00.000Z',
    });
    expect(unknown).toBeUndefined();
  });

  it('stores a server-created forms record link when provided', async () => {
    const repo = new InMemoryPresenceRepository();
    const created = await repo.createRecord(
      { status: 'business_trip', startAt: '2026-05-25T08:00:00.000Z' },
      ACTOR,
      { formRecordId: 'form-record-001' },
    );

    expect(created.formRecordId).toBe('form-record-001');
    await expect(repo.listUserRecords(ACTOR.enterpriseId, ACTOR.userId)).resolves.toEqual([
      expect.objectContaining({ formRecordId: 'form-record-001' }),
    ]);
  });

  it('findOverlappingRecord ignores working and cancelled records, returns latest overlap', async () => {
    const repo = new InMemoryPresenceRepository();
    await repo.createRecord(
      {
        status: 'business_trip',
        startAt: '2026-05-25T08:00:00.000Z',
        endAt: '2026-05-25T18:00:00.000Z',
      },
      ACTOR,
    );
    const cancelled = await repo.createRecord(
      { status: 'leave', startAt: '2026-05-25T10:00:00.000Z' },
      ACTOR,
    );
    await repo.cancelRecord({
      recordId: cancelled.id,
      actorUserId: ACTOR.userId,
      cancelledAt: '2026-05-25T10:30:00.000Z',
    });
    await repo.createRecord(
      { status: 'working', startAt: '2026-05-25T09:00:00.000Z', endAt: '2026-05-25T19:00:00.000Z' },
      ACTOR,
    );

    const overlap = await repo.findOverlappingRecord({
      enterpriseId: 'ent-1',
      userId: 'user-1',
      startAt: '2026-05-25T14:00:00.000Z',
      endAt: '2026-05-25T16:00:00.000Z',
      exemptStatusKey: 'working',
    });

    expect(overlap?.status).toBe('business_trip');

    const noOverlap = await repo.findOverlappingRecord({
      enterpriseId: 'ent-1',
      userId: 'user-1',
      startAt: '2026-05-26T08:00:00.000Z',
      endAt: '2026-05-26T18:00:00.000Z',
      exemptStatusKey: 'working',
    });
    expect(noOverlap).toBeUndefined();
  });

  it('open-ended overlap query treats undefined endAt as infinity', async () => {
    const repo = new InMemoryPresenceRepository();
    await repo.createRecord({ status: 'leave', startAt: '2026-05-25T00:00:00.000Z' }, ACTOR);

    const overlap = await repo.findOverlappingRecord({
      enterpriseId: 'ent-1',
      userId: 'user-1',
      startAt: '2026-06-01T00:00:00.000Z',
      exemptStatusKey: 'working',
    });
    expect(overlap?.status).toBe('leave');
  });

  it('ensures preset status types idempotently without overwriting archived or renamed presets', async () => {
    const repo = new InMemoryPresenceRepository();

    await repo.ensurePresetStatusTypes('ent-1');
    const first = await repo.listStatusTypes('ent-1', { includeArchived: true });
    expect(first).toHaveLength(5);
    expect(first[0]).toMatchObject({
      key: 'working',
      label: '在岗',
      isPreset: true,
      isDefault: true,
      status: 'active',
      sortOrder: 10,
    });

    const trip = first.find((type) => type.key === 'business_trip')!;
    await repo.updateStatusType('ent-1', trip.id, { label: '商务出差' });
    await repo.setStatusTypeStatus('ent-1', trip.id, 'archived');
    await repo.ensurePresetStatusTypes('ent-1');

    const second = await repo.listStatusTypes('ent-1', { includeArchived: true });
    expect(second).toHaveLength(5);
    expect(second.find((type) => type.key === 'business_trip')).toMatchObject({
      label: '商务出差',
      status: 'archived',
    });
  });

  it('moves the default status atomically in memory and isolates status types by enterprise', async () => {
    const repo = new InMemoryPresenceRepository();
    await repo.ensurePresetStatusTypes('ent-1');
    await repo.ensurePresetStatusTypes('ent-2');
    const created = await repo.createStatusType({
      enterpriseId: 'ent-1',
      key: 'vip_visit',
      label: '贵宾接待',
      sortOrder: 60,
      createdBy: 'user-1',
    });

    await repo.setDefaultStatusType('ent-1', created.id);

    const enterpriseOne = await repo.listStatusTypes('ent-1', { includeArchived: false });
    expect(enterpriseOne.filter((type) => type.isDefault)).toEqual([
      expect.objectContaining({ key: 'vip_visit' }),
    ]);
    expect(await repo.findStatusTypeById('ent-2', created.id)).toBeUndefined();
    expect(
      (await repo.listStatusTypes('ent-2', { includeArchived: false })).find(
        (type) => type.isDefault,
      ),
    ).toMatchObject({ key: 'working' });
  });

  it('sums active record text bytes with the same filters as listActiveRecords, including multibyte remarks', async () => {
    const repo = new InMemoryPresenceRepository();
    const active = await repo.createRecord(
      {
        status: 'business_trip',
        startAt: '2026-05-25T08:00:00.000Z',
        endAt: '2026-05-25T18:00:00.000Z',
        remark: '客户拜访🙂 abc',
      },
      ACTOR,
    );
    await repo.createRecord(
      {
        status: 'leave',
        startAt: '2026-05-25T08:00:00.000Z',
        endAt: '2026-05-25T18:00:00.000Z',
        remark: '其他用户不应计入',
      },
      OTHER_USER_ACTOR,
    );
    const cancelled = await repo.createRecord(
      {
        status: 'out',
        startAt: '2026-05-25T08:00:00.000Z',
        endAt: '2026-05-25T18:00:00.000Z',
        remark: '已取消不应计入'.repeat(20),
      },
      ACTOR,
    );
    await repo.cancelRecord({
      recordId: cancelled.id,
      actorUserId: ACTOR.userId,
      cancelledAt: '2026-05-25T09:00:00.000Z',
    });
    await repo.createRecord(
      {
        status: 'business_trip',
        startAt: '2026-05-26T08:00:00.000Z',
        endAt: '2026-05-26T18:00:00.000Z',
        remark: '时段之外不应计入',
      },
      ACTOR,
    );
    await repo.createRecord(
      {
        status: 'business_trip',
        startAt: '2026-05-25T08:00:00.000Z',
        endAt: '2026-05-25T18:00:00.000Z',
        remark: '其他企业不应计入',
      },
      { ...ACTOR, enterpriseId: 'ent-2' },
    );

    const query = {
      enterpriseId: 'ent-1',
      at: '2026-05-25T12:00:00.000Z',
      userIds: ['user-1'],
    };
    const listed = await repo.listActiveRecords(query);
    expect(listed.map((record) => record.id)).toEqual([active.id]);
    const expected = listed.reduce((total, record) => total + textBytes(record), 0);
    expect(expected).toBeGreaterThan(Buffer.byteLength(active.remark ?? '', 'utf8'));
    expect(expected).toBeGreaterThan(
      ['id', 'enterpriseId', 'userId', 'employeeNo', 'userName', 'departmentId', 'departmentName', 'status', 'startAt', 'endAt', 'remark', 'createdBy', 'createdAt', 'formRecordId']
        .map((field) => String(active[field as keyof typeof active] ?? ''))
        .join('').length,
    );
    await expect(repo.sumActiveRecordTextBytes(query)).resolves.toBe(expected);

    const allActive = await repo.listActiveRecords({
      enterpriseId: 'ent-1',
      at: '2026-05-25T12:00:00.000Z',
    });
    await expect(
      repo.sumActiveRecordTextBytes({ enterpriseId: 'ent-1', at: '2026-05-25T12:00:00.000Z' }),
    ).resolves.toBe(allActive.reduce((total, record) => total + textBytes(record), 0));

    await expect(
      repo.sumActiveRecordTextBytes({
        enterpriseId: 'ent-1',
        at: '2026-05-25T12:00:00.000Z',
        userIds: ['user-2'],
      }),
    ).resolves.toBeGreaterThan(0);
    await expect(
      repo.sumActiveRecordTextBytes({
        enterpriseId: 'ent-1',
        at: '2026-05-26T12:00:00.000Z',
        userIds: ['missing-user'],
      }),
    ).resolves.toBe(0);
    await expect(
      repo.sumActiveRecordTextBytes({
        enterpriseId: 'ent-missing',
        at: '2026-05-25T12:00:00.000Z',
      }),
    ).resolves.toBe(0);
  });

  it('uses the supplied default status key as the overlap exemption', async () => {
    const repo = new InMemoryPresenceRepository();
    await repo.createRecord({ status: 'working', startAt: '2026-05-25T08:00:00.000Z' }, ACTOR);
    await repo.createRecord({ status: 'vip_visit', startAt: '2026-05-25T08:00:00.000Z' }, ACTOR);

    const workingExempt = await repo.findOverlappingRecord({
      enterpriseId: 'ent-1',
      userId: 'user-1',
      startAt: '2026-05-25T09:00:00.000Z',
      exemptStatusKey: 'working',
    });
    expect(workingExempt?.status).toBe('vip_visit');

    const customExempt = await repo.findOverlappingRecord({
      enterpriseId: 'ent-1',
      userId: 'user-1',
      startAt: '2026-05-25T09:00:00.000Z',
      exemptStatusKey: 'vip_visit',
    });
    expect(customExempt?.status).toBe('working');
  });
});
