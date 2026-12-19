import { describe, expect, it } from 'vitest';
import { InMemoryFormsRepository } from './in-memory-forms.repository';

describe('InMemoryFormsRepository', () => {
  it('keeps definitions, fields, records, and values isolated by enterpriseId', async () => {
    const repository = new InMemoryFormsRepository();
    const definition = await repository.createDefinition({
      id: 'definition-1',
      enterpriseId: 'ent-a',
      slotKey: 'profile.employee',
      ownerModule: 'profile',
      createdBy: 'user-a',
    });
    await repository.createDefinition({
      id: 'definition-2',
      enterpriseId: 'ent-b',
      slotKey: 'profile.employee',
      ownerModule: 'profile',
      createdBy: 'user-b',
    });

    await repository.createField({
      enterpriseId: 'ent-a',
      definitionId: definition.id,
      fieldKey: 'nickname',
      label: '昵称',
      fieldType: 'text',
      required: false,
      sortOrder: 1,
    });
    const record = await repository.createRecord({
      enterpriseId: 'ent-a',
      definitionId: definition.id,
      slotKey: definition.slotKey,
      definitionRevision: definition.revision,
      subjectType: 'employee',
      subjectId: 'employee-a',
      submittedBy: 'user-a',
    });
    await repository.createRecordValue({
      enterpriseId: 'ent-a',
      recordId: record.id,
      fieldKey: 'nickname',
      fieldLabelSnapshot: '昵称',
      fieldTypeSnapshot: 'text',
      value: 'A',
      sortOrderSnapshot: 1,
    });

    await expect(repository.findDefinitionById('ent-a', definition.id)).resolves.toEqual(
      definition,
    );
    await expect(repository.findDefinitionById('ent-b', definition.id)).resolves.toBeUndefined();
    await expect(repository.findDefinitionBySlotKey('ent-a', 'profile.employee')).resolves.toEqual(
      definition,
    );
    await expect(repository.listFieldsByDefinitionId('ent-b', definition.id)).resolves.toEqual([]);
    await expect(repository.findRecordById('ent-b', record.id)).resolves.toBeUndefined();
    await expect(repository.listValuesByRecordId('ent-b', record.id)).resolves.toEqual([]);
  });

  it('rejects child writes when the parent belongs to another enterprise', async () => {
    const repository = new InMemoryFormsRepository();
    const definition = await repository.createDefinition({
      id: 'definition-1',
      enterpriseId: 'ent-a',
      slotKey: 'profile.employee',
      ownerModule: 'profile',
      createdBy: 'user-a',
    });
    const record = await repository.createRecord({
      enterpriseId: 'ent-a',
      definitionId: definition.id,
      slotKey: definition.slotKey,
      definitionRevision: definition.revision,
      subjectType: 'employee',
      subjectId: 'employee-a',
      submittedBy: 'user-a',
    });

    await expect(
      repository.createField({
        enterpriseId: 'ent-b',
        definitionId: definition.id,
        fieldKey: 'nickname',
        label: '昵称',
        fieldType: 'text',
        required: false,
        sortOrder: 1,
      }),
    ).rejects.toThrow('FORM_DEFINITION_NOT_FOUND');
    await expect(
      repository.createRecordValue({
        enterpriseId: 'ent-b',
        recordId: record.id,
        fieldKey: 'nickname',
        fieldLabelSnapshot: '昵称',
        fieldTypeSnapshot: 'text',
        value: 'A',
        sortOrderSnapshot: 1,
      }),
    ).rejects.toThrow('FORM_RECORD_NOT_FOUND');
  });

  it('batch-reads metadata without values and isolates by enterprise', async () => {
    const repository = new InMemoryFormsRepository();
    const definition = await repository.createDefinition({
      enterpriseId: 'ent-a',
      slotKey: 'presence.status.leave',
      ownerModule: 'presence',
      createdBy: 'user-a',
    });
    const first = await repository.createRecord({
      enterpriseId: 'ent-a',
      definitionId: definition.id,
      slotKey: definition.slotKey,
      definitionRevision: definition.revision,
      subjectType: 'employee',
      subjectId: 'employee-a',
      submittedBy: 'user-a',
    });
    const second = await repository.createRecord({
      enterpriseId: 'ent-a',
      definitionId: definition.id,
      slotKey: definition.slotKey,
      definitionRevision: definition.revision,
      subjectType: 'employee',
      subjectId: 'employee-b',
      submittedBy: 'user-a',
    });
    await repository.createDefinition({
      enterpriseId: 'ent-b',
      slotKey: 'presence.status.leave',
      ownerModule: 'presence',
      createdBy: 'user-b',
    });
    const otherDefinition = (await repository.findDefinitionBySlotKey(
      'ent-b',
      'presence.status.leave',
    ))!;
    const otherEnterprise = await repository.createRecord({
      enterpriseId: 'ent-b',
      definitionId: otherDefinition.id,
      slotKey: otherDefinition.slotKey,
      definitionRevision: otherDefinition.revision,
      subjectType: 'employee',
      subjectId: 'employee-a',
      submittedBy: 'user-b',
    });
    await repository.createRecordValue({
      enterpriseId: 'ent-a',
      recordId: first.id,
      fieldKey: 'dest',
      fieldLabelSnapshot: '目的地',
      fieldTypeSnapshot: 'text',
      value: '上海',
      sortOrderSnapshot: 1,
    });

    const metadata = await repository.findRecordsByIds('ent-a', [first.id, second.id, 'missing']);
    expect(metadata.map((record) => record.id)).toEqual([first.id, second.id]);
    for (const record of metadata) {
      expect(record).not.toHaveProperty('values');
    }

    await expect(repository.findRecordsByIds('ent-a', [])).resolves.toEqual([]);
    await expect(repository.findRecordsByIds('ent-a', ['missing'])).resolves.toEqual([]);
    await expect(
      repository.findRecordsByIds('ent-a', [otherEnterprise.id]),
    ).resolves.toEqual([]);
    await expect(repository.findRecordsWithValuesByIds('ent-a', [])).resolves.toEqual([]);
  });

  it('batch-reads records with values sorted by sortOrderSnapshot in one call', async () => {
    const repository = new InMemoryFormsRepository();
    const definition = await repository.createDefinition({
      enterpriseId: 'ent-a',
      slotKey: 'presence.status.leave',
      ownerModule: 'presence',
      createdBy: 'user-a',
    });
    const first = await repository.createRecord({
      enterpriseId: 'ent-a',
      definitionId: definition.id,
      slotKey: definition.slotKey,
      definitionRevision: definition.revision,
      subjectType: 'employee',
      subjectId: 'employee-a',
      submittedBy: 'user-a',
    });
    const second = await repository.createRecord({
      enterpriseId: 'ent-a',
      definitionId: definition.id,
      slotKey: definition.slotKey,
      definitionRevision: definition.revision,
      subjectType: 'employee',
      subjectId: 'employee-b',
      submittedBy: 'user-a',
    });
    await repository.createDefinition({
      enterpriseId: 'ent-b',
      slotKey: 'presence.status.leave',
      ownerModule: 'presence',
      createdBy: 'user-b',
    });
    const otherDefinition = (await repository.findDefinitionBySlotKey(
      'ent-b',
      'presence.status.leave',
    ))!;
    const otherEnterprise = await repository.createRecord({
      enterpriseId: 'ent-b',
      definitionId: otherDefinition.id,
      slotKey: otherDefinition.slotKey,
      definitionRevision: otherDefinition.revision,
      subjectType: 'employee',
      subjectId: 'employee-c',
      submittedBy: 'user-b',
    });

    await repository.createRecordValue({
      enterpriseId: 'ent-a',
      recordId: first.id,
      fieldKey: 'second',
      fieldLabelSnapshot: '第二',
      fieldTypeSnapshot: 'text',
      value: 'B',
      sortOrderSnapshot: 20,
    });
    await repository.createRecordValue({
      enterpriseId: 'ent-a',
      recordId: first.id,
      fieldKey: 'first',
      fieldLabelSnapshot: '第一',
      fieldTypeSnapshot: 'text',
      value: 'A',
      sortOrderSnapshot: 10,
    });
    await repository.createRecordValue({
      enterpriseId: 'ent-a',
      recordId: second.id,
      fieldKey: 'only',
      fieldLabelSnapshot: '唯一',
      fieldTypeSnapshot: 'text',
      value: 'C',
      sortOrderSnapshot: 5,
    });

    const records = await repository.findRecordsWithValuesByIds('ent-a', [
      second.id,
      first.id,
      'missing',
      otherEnterprise.id,
    ]);
    expect(records.map((record) => record.id)).toEqual([first.id, second.id]);
    expect(records[0].values?.map((value) => value.fieldKey)).toEqual(['first', 'second']);
    expect(records[1].values?.map((value) => value.fieldKey)).toEqual(['only']);
    expect(records.map((record) => record.id)).not.toContain(otherEnterprise.id);
  });
});
