import { ApiError } from '@work/errors';
import {
  PRESENCE_EXPORT_BASE_COLUMNS,
  PRESENCE_EXPORT_COLUMN_LABELS,
  PRESENCE_EXPORT_MAX_CELLS,
  PRESENCE_EXPORT_MAX_DYNAMIC_COLUMNS,
  PRESENCE_EXPORT_MAX_PAYLOAD_BYTES,
  PRESENCE_EXPORT_MAX_ROWS,
  type PresenceBoardEntryDto,
  type PresenceBoardExportOptions,
} from '@work/presence-contract';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type {
  PresenceFormsLinkRecordView,
  PresenceFormsLinkValueView,
} from '../forms-link/presence-forms-link.port';
import {
  buildPresenceBoardExportTable,
  measureBasePayloadBytes,
  renderPresenceBoardWorkbook,
  sanitizeSpreadsheetText,
  type PresenceBoardExportCell,
  type PresenceBoardExportTable,
} from './presence-board-export.workbook';

function entry(overrides: Partial<PresenceBoardEntryDto> = {}): PresenceBoardEntryDto {
  return {
    userId: 'user-001',
    employeeNo: 'E001',
    userName: 'Alice',
    departmentId: 'department-001',
    departmentName: '运营',
    status: 'working',
    statusLabel: '在岗',
    isDefault: true,
    ...overrides,
  };
}

function awayEntry(overrides: Partial<PresenceBoardEntryDto> = {}): PresenceBoardEntryDto {
  return entry({
    status: 'business_trip',
    statusLabel: '出差',
    isDefault: false,
    startAt: '2026-12-19T01:00:00.000Z',
    endAt: '2026-12-19T09:00:00.000Z',
    remark: '客户拜访',
    recordId: 'record-001',
    formRecordId: 'form-001',
    ...overrides,
  });
}

function formValue(
  overrides: Partial<PresenceFormsLinkValueView> = {},
): PresenceFormsLinkValueView {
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

function allColumnsOptions(
  overrides: Partial<PresenceBoardExportOptions> = {},
): PresenceBoardExportOptions {
  return { columns: [...PRESENCE_EXPORT_BASE_COLUMNS], includeFormFields: false, ...overrides };
}

function cellValues(table: PresenceBoardExportTable): Array<Array<string | number | null>> {
  return table.rows.map((row) =>
    row.map((cell) => (cell === null ? null : cell.value)),
  );
}

function headerValues(table: PresenceBoardExportTable): string[] {
  return table.header.map((cell) => String(cell.value));
}

function compactTable(
  items: PresenceBoardEntryDto[],
  options: PresenceBoardExportOptions,
  records: PresenceFormsLinkRecordView[] = [],
): PresenceBoardExportTable {
  return buildPresenceBoardExportTable(items, options, records);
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

function expectWellFormedXml(xml: string, label: string): void {
  const stripped = xml.replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const stack: string[] = [];
  const tagPattern = /<(\/?)([A-Za-z_][\w:.-]*)([^>]*?)(\/?)>/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = tagPattern.exec(stripped))) {
    const between = stripped.slice(lastIndex, match.index);
    expect(between, `${label}: unescaped < in text`).not.toContain('<');
    expect(
      /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(between),
      `${label}: unescaped & in text`,
    ).toBe(false);
    lastIndex = tagPattern.lastIndex;
    const closing = match[1] === '/';
    const name = match[2];
    const selfClosing = match[4] === '/';
    if (closing) {
      expect(stack.pop(), `${label}: unexpected closing </${name}>`).toBe(name);
    } else if (!selfClosing) {
      stack.push(name);
    }
  }
  expect(stripped.slice(lastIndex)).not.toContain('<');
  expect(stack, `${label}: unclosed tags`).toEqual([]);
}

describe('presence board export workbook', () => {
  it('keeps the public contract constants in sync with the task budget', () => {
    expect(PRESENCE_EXPORT_BASE_COLUMNS).toEqual([
      'userName',
      'employeeNo',
      'departmentName',
      'statusLabel',
      'startAt',
      'endAt',
      'remark',
    ]);
    expect(PRESENCE_EXPORT_COLUMN_LABELS).toEqual({
      userName: '姓名',
      employeeNo: '工号',
      departmentName: '部门',
      statusLabel: '状态',
      startAt: '开始时间',
      endAt: '结束时间',
      remark: '备注',
    });
    expect(PRESENCE_EXPORT_MAX_ROWS).toBe(10_000);
    expect(PRESENCE_EXPORT_MAX_DYNAMIC_COLUMNS).toBe(100);
    expect(PRESENCE_EXPORT_MAX_CELLS).toBe(500_000);
    expect(PRESENCE_EXPORT_MAX_PAYLOAD_BYTES).toBe(64 * 1024 * 1024);
  });

  it('outputs only selected base columns in the fixed contract order', () => {
    const table = compactTable([awayEntry()], {
      columns: ['remark', 'userName', 'statusLabel'],
      includeFormFields: false,
    });

    expect(headerValues(table)).toEqual(['姓名', '状态', '备注']);
    expect(cellValues(table)).toEqual([['Alice', '出差', '客户拜访']]);
    expect(table.formColumns).toEqual([]);
    expect(table.header.every((cell) => cell.type === String)).toBe(true);
  });

  it('maps realtime roster fields, keeps server labels, and writes blank cells for missing values', () => {
    const table = compactTable(
      [
        entry({ userName: 'Alice', departmentName: undefined }),
        awayEntry({
          userId: 'user-002',
          employeeNo: 'E002',
          userName: 'Bob',
          departmentId: 'department-live',
          departmentName: '实时部门',
          status: 'client_visit',
          statusLabel: '客户驻场',
          remark: undefined,
        }),
      ],
      allColumnsOptions(),
    );

    expect(headerValues(table)).toEqual([
      '姓名',
      '工号',
      '部门',
      '状态',
      '开始时间',
      '结束时间',
      '备注',
    ]);
    expect(cellValues(table)).toEqual([
      ['Alice', 'E001', null, '在岗', null, null, null],
      [
        'Bob',
        'E002',
        '实时部门',
        '客户驻场',
        '2026-12-19T01:00:00.000Z',
        '2026-12-19T09:00:00.000Z',
        null,
      ],
    ]);
    expect(JSON.stringify(cellValues(table))).not.toContain('—');
  });

  it('removes illegal XML controls and prefixes exactly one quote for formula-like text', () => {
    expect(sanitizeSpreadsheetText('=1+1')).toBe("'=1+1");
    expect(sanitizeSpreadsheetText('+SUM(1,2)')).toBe("'+SUM(1,2)");
    expect(sanitizeSpreadsheetText('-2+3')).toBe("'-2+3");
    expect(sanitizeSpreadsheetText('@cmd')).toBe("'@cmd");
    expect(sanitizeSpreadsheetText('  =1+1')).toBe("'  =1+1");
    expect(sanitizeSpreadsheetText('\t=1+1')).toBe("'\t=1+1");
    expect(sanitizeSpreadsheetText('\r=1+1')).toBe("'\r=1+1");
    expect(sanitizeSpreadsheetText('safe text')).toBe('safe text');
    expect(sanitizeSpreadsheetText("'=1+1")).toBe("'=1+1");
    expect(sanitizeSpreadsheetText('\u0000\u0001\u000B\u000C\u001F')).toBe('');
    expect(sanitizeSpreadsheetText('a\u0000b\u0001c\u000Bd\u000Ce\u001Ff')).toBe('abcdef');
    expect(sanitizeSpreadsheetText('\u0000=1+1')).toBe("'=1+1");
    expect(sanitizeSpreadsheetText('line1\nline2\tend\r\n')).toBe('line1\nline2\tend\r\n');
    expect(sanitizeSpreadsheetText('=IF(1,2,3)')).toBe("'=IF(1,2,3)");
    expect(sanitizeSpreadsheetText("'already quoted")).toBe("'already quoted");
  });

  it('renders the formula injection matrix into real xlsx text cells without formula nodes', async () => {
    const table = buildPresenceBoardExportTable(
      [
        awayEntry({
          userName: '+SUM(1,2)',
          remark: '=1+1',
          statusLabel: '=HACK',
          formRecordId: 'form-001',
        }),
      ],
      allColumnsOptions({ includeFormFields: true }),
      [
        formRecord('form-001', [
          formValue({ fieldKey: 'value', label: '=LABEL', value: '-2+3', sortOrder: 1 }),
          formValue({ fieldKey: 'tabular', label: 'tab', value: '\t=1+1', sortOrder: 2 }),
          formValue({ fieldKey: 'spaced', label: 'space', value: '  =1+1', sortOrder: 3 }),
          formValue({ fieldKey: 'number', label: '数量', fieldType: 'number', value: -1, sortOrder: 4 }),
          formValue({ fieldKey: 'safe', label: '安全', value: '普通文本', sortOrder: 5 }),
          formValue({ fieldKey: 'quoted', label: '已转义', value: "'=1+1", sortOrder: 6 }),
        ]),
      ],
    );

    expect(table.formColumns.map((column) => column.label)).toEqual([
      '=HACK · =LABEL',
      '=HACK · tab',
      '=HACK · space',
      '=HACK · 数量',
      '=HACK · 安全',
      '=HACK · 已转义',
    ]);
    expect(headerValues(table)[7]).toBe("'=HACK · =LABEL");

    const numericCell = table.rows[0][7 + 3];
    expect(numericCell).toEqual({ value: -1, type: Number });
    expect(table.rows[0][7 + 5]).toEqual({ value: "'=1+1", type: String });
    for (const row of table.rows) {
      for (const cell of row) {
        if (cell !== null) {
          expect(cell.type).not.toBe('Formula' as unknown as StringConstructor);
        }
      }
    }
    const allCells: PresenceBoardExportCell[] = table.rows.flatMap((row) =>
      row.filter((cell): cell is PresenceBoardExportCell => cell !== null),
    );
    expect(allCells.filter((cell) => cell.type === String).every((cell) => typeof cell.value === 'string')).toBe(true);
    expect(allCells.filter((cell) => cell.type === Number).every((cell) => typeof cell.value === 'number')).toBe(true);

    const buffer = await renderPresenceBoardWorkbook(table);
    expect(buffer.subarray(0, 2).toString('utf8')).toBe('PK');
    const entries = unzipSync(new Uint8Array(buffer));
    const sheetXml = strFromU8(entries['xl/worksheets/sheet1.xml']);
    const sharedXml = strFromU8(entries['xl/sharedStrings.xml']);
    expect(/<f\b/.test(sheetXml)).toBe(false);
    expect(sharedXml).toContain("'=1+1");
    expect(sharedXml).toContain("'+SUM(1,2)");
    expect(sharedXml).toContain("'-2+3");
    expect(sharedXml).toContain("'=HACK · =LABEL");
    expect(sharedXml).toContain("'\t=1+1");
    expect(sharedXml).toContain("'  =1+1");
    expect(sharedXml).toContain('普通文本');
    const rows = readWorkbookRows(buffer);
    expect(rows[1][0]).toBe("'+SUM(1,2)");
    expect(rows[1][6]).toBe("'=1+1");
    expect(rows[0][7]).toBe("'=HACK · =LABEL");
    expect(rows[1][7]).toBe("'-2+3");
    expect(rows[1][8]).toBe("'\t=1+1");
    expect(rows[1][9]).toBe("'  =1+1");
    expect(rows[1][10]).toBe('-1');
    expect(rows[1][11]).toBe('普通文本');
  });

  it('round-trips constructor/toString/prototype-key text and strips illegal XML characters', async () => {
    const rawRemark =
      'toString <>&" 中文😀\u0000\u0001\u000B\u000C\u001F tail';
    const rawFormText = 'constructor 数据 <>&" 中文😀\u0000\u0001\u000B\u000C\u001F end';
    const rawLabel = 'toString <>&" 中文😀\u0000\u0001\u000B\u000C\u001F label';
    const table = buildPresenceBoardExportTable(
      [
        awayEntry({
          userName: 'constructor',
          remark: rawRemark,
          formRecordId: 'form-001',
        }),
      ],
      allColumnsOptions({ includeFormFields: true }),
      [
        formRecord('form-001', [
          formValue({ fieldKey: 'constructor', label: rawLabel, value: rawFormText, sortOrder: 1 }),
          formValue({
            fieldKey: 'toString',
            label: 'toString',
            value: 'toString-value',
            sortOrder: 2,
          }),
          formValue({
            fieldKey: 'hasOwnProperty',
            label: 'valueOf',
            value: 'prototype-value',
            sortOrder: 3,
          }),
        ]),
      ],
    );

    expect(table.formColumns[1].label).toBe('出差 · toString');
    const buffer = await renderPresenceBoardWorkbook(table);
    const entries = unzipSync(new Uint8Array(buffer));
    for (const required of [
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
      'xl/sharedStrings.xml',
    ]) {
      expect(entries[required], `missing OOXML entry ${required}`).toBeDefined();
      expectWellFormedXml(strFromU8(entries[required]), required);
    }

    const sharedXml = strFromU8(entries['xl/sharedStrings.xml']);
    const sstMatch = /<sst\b([^>]*)>/.exec(sharedXml);
    expect(sstMatch).not.toBeNull();
    const siCount = [...sharedXml.matchAll(/<si>/g)].length;
    expect(siCount).toBeGreaterThan(0);
    // write-excel-file 4.1.20 omits count/uniqueCount; if present they must agree.
    const uniqueCountMatch = /\buniqueCount="(\d+)"/.exec(sstMatch?.[1] ?? '');
    if (uniqueCountMatch) {
      expect(Number(uniqueCountMatch[1])).toBe(siCount);
    }
    expect(sharedXml.match(/<si>/g)?.length).toBe(sharedXml.match(/<\/si>/g)?.length);
    const sheetXml = strFromU8(entries['xl/worksheets/sheet1.xml']);
    expect(/<f\b/.test(sheetXml)).toBe(false);
    for (const match of sheetXml.matchAll(/<c\b[^>]*\bt="s"[^>]*>[\s\S]*?<v>(\d+)<\/v>/g)) {
      expect(Number(match[1])).toBeLessThan(siCount);
    }

    const rows = readWorkbookRows(buffer);
    expect(rows[1][0]).toBe('constructor');
    expect(rows[1][6]).toBe('toString <>&" 中文😀 tail');
    expect(rows[0][7]).toBe('出差 · toString <>&" 中文😀 label');
    expect(rows[1][7]).toBe('constructor 数据 <>&" 中文😀 end');
    expect(rows[1][8]).toBe('toString-value');
    expect(rows[1][9]).toBe('prototype-value');
    expect(sharedXml).not.toContain('[object Object]');
    expect(sharedXml).not.toContain('_x0000_');
    expect(rawRemark).toContain('\u0000');
    expect(rawFormText).toContain('\u0001');
    expect(rows.flat().join('|')).not.toContain('\u0000');
    expect(rows.flat().join('|')).not.toContain('\u001F');
  });

  it('builds dynamic forms columns from authorized records only, in first-seen row/value order', () => {
    const table = buildPresenceBoardExportTable(
      [
        awayEntry({ userId: 'user-001', formRecordId: 'form-001' }),
        awayEntry({
          userId: 'user-002',
          employeeNo: 'E002',
          userName: 'Bob',
          status: 'leave',
          statusLabel: '休假',
          remark: '休假中',
          recordId: 'record-002',
          formRecordId: 'form-002',
        }),
        awayEntry({
          userId: 'user-003',
          employeeNo: 'E003',
          userName: 'Carol',
          status: 'leave',
          statusLabel: '休假',
          recordId: 'record-003',
          formRecordId: 'form-003',
        }),
        entry({ userId: 'user-004', employeeNo: 'E004', userName: 'Dora' }),
      ],
      allColumnsOptions({ includeFormFields: true }),
      [
        formRecord('form-001', [
          formValue({ fieldKey: 'z_last', label: '最后', value: 'Z', sortOrder: 20 }),
          formValue({ fieldKey: 'a_first', label: '最先', value: 'A', sortOrder: 10 }),
          formValue({ fieldKey: 'b_same', label: '同序b', value: 'B', sortOrder: 15 }),
          formValue({ fieldKey: 'a_same', label: '同序a', value: 'A2', sortOrder: 15 }),
        ]),
        formRecord(
          'form-002',
          [
            formValue({ fieldKey: 'a_first', label: '新的标签', value: 'second-row', sortOrder: 10 }),
            formValue({ fieldKey: 'note', label: '', value: '无标签', sortOrder: 1 }),
          ],
          { slotKey: 'presence.status.leave', subjectId: 'user-002' },
        ),
        // Wrong subject: must not contribute a column or a value.
        formRecord(
          'form-003',
          [formValue({ fieldKey: 'leaked', label: '越权字段', value: 'LEAKED', sortOrder: 1 })],
          { slotKey: 'presence.status.leave', subjectId: 'someone-else' },
        ),
        // Wrong slot for the matching row: must not contribute either.
        formRecord(
          'form-001',
          [formValue({ fieldKey: 'leaked2', label: '错槽字段', value: 'LEAKED2', sortOrder: 99 })],
          { slotKey: 'presence.status.leave' },
        ),
        formRecord(
          'form-extra',
          [formValue({ fieldKey: 'extra', label: '多余记录', value: 'EXTRA', sortOrder: 1 })],
          { subjectId: 'user-001' },
        ),
      ],
    );

    expect(table.formColumns.map((column) => [column.slotKey, column.fieldKey, column.label])).toEqual([
      ['presence.status.business_trip', 'a_first', '出差 · 最先'],
      ['presence.status.business_trip', 'a_same', '出差 · 同序a'],
      ['presence.status.business_trip', 'b_same', '出差 · 同序b'],
      ['presence.status.business_trip', 'z_last', '出差 · 最后'],
      ['presence.status.leave', 'note', '休假 · note'],
      ['presence.status.leave', 'a_first', '休假 · 新的标签'],
    ]);
    expect(headerValues(table).slice(7)).toEqual([
      '出差 · 最先',
      '出差 · 同序a',
      '出差 · 同序b',
      '出差 · 最后',
      '休假 · note',
      '休假 · 新的标签',
    ]);
    const rows = cellValues(table);
    expect(rows[0].slice(7)).toEqual(['A', 'A2', 'B', 'Z', null, null]);
    expect(rows[1].slice(7)).toEqual([null, null, null, null, '无标签', 'second-row']);
    expect(rows[2].slice(7)).toEqual([null, null, null, null, null, null]);
    expect(rows[3].slice(7)).toEqual([null, null, null, null, null, null]);
    expect(JSON.stringify(rows)).not.toContain('LEAKED');
    expect(JSON.stringify(rows)).not.toContain('EXTRA');
  });

  it('emits no forms columns without authorized records or when includeFormFields is false', () => {
    const items = [awayEntry()];
    const records = [
      formRecord('form-001', [formValue({ value: 'SECRET' })], { subjectId: 'someone-else' }),
    ];

    const noAuthorized = buildPresenceBoardExportTable(
      items,
      allColumnsOptions({ includeFormFields: true }),
      records,
    );
    expect(noAuthorized.formColumns).toEqual([]);
    expect(headerValues(noAuthorized)).toEqual([
      '姓名',
      '工号',
      '部门',
      '状态',
      '开始时间',
      '结束时间',
      '备注',
    ]);

    const disabled = buildPresenceBoardExportTable(
      items,
      allColumnsOptions({ includeFormFields: false }),
      [formRecord('form-001', [formValue({ value: 'SECRET' })])],
    );
    expect(disabled.formColumns).toEqual([]);
    expect(JSON.stringify(cellValues(disabled))).not.toContain('SECRET');
  });

  it('formats each forms field type for readable export without leaking file ids', () => {
    const table = buildPresenceBoardExportTable(
      [awayEntry({ formRecordId: 'form-001' })],
      allColumnsOptions({ includeFormFields: true }),
      [
        formRecord('form-001', [
          formValue({ fieldKey: 'text', label: '文本', fieldType: 'text', value: '文本值', sortOrder: 1 }),
          formValue({ fieldKey: 'date', label: '日期', fieldType: 'date', value: '2026-12-19', sortOrder: 2 }),
          formValue({ fieldKey: 'number', label: '数字', fieldType: 'number', value: 42, sortOrder: 3 }),
          formValue({ fieldKey: 'bad_number', label: '坏数字', fieldType: 'number', value: 'NaN', sortOrder: 4 }),
          formValue({
            fieldKey: 'single',
            label: '单选',
            fieldType: 'single_select',
            value: 'key_a',
            displaySnapshot: { key: 'key_a', label: '选项A' },
            sortOrder: 5,
          }),
          formValue({
            fieldKey: 'single_raw',
            label: '单选无快照',
            fieldType: 'single_select',
            value: 'key_b',
            sortOrder: 6,
          }),
          formValue({
            fieldKey: 'multi',
            label: '多选',
            fieldType: 'multi_select',
            value: ['a', 'b'],
            displaySnapshot: [
              { key: 'a', label: '甲' },
              { key: 'b', label: '乙' },
            ],
            sortOrder: 7,
          }),
          formValue({
            fieldKey: 'multi_raw',
            label: '多选无快照',
            fieldType: 'multi_select',
            value: ['c', 'd'],
            sortOrder: 8,
          }),
          formValue({
            fieldKey: 'employee',
            label: '人员',
            fieldType: 'employee',
            value: ['employee-1', 'employee-2'],
            displaySnapshot: [
              { id: 'employee-1', name: '张三', employeeNo: 'E001' },
              { id: 'employee-2', name: '李四', employeeNo: 'E002' },
            ],
            sortOrder: 9,
          }),
          formValue({
            fieldKey: 'employee_raw',
            label: '人员无快照',
            fieldType: 'employee',
            value: ['employee-1', 'employee-2'],
            sortOrder: 10,
          }),
          formValue({
            fieldKey: 'file',
            label: '文件',
            fieldType: 'file',
            value: ['file-secret-1', 'file-secret-2'],
            sortOrder: 11,
          }),
          formValue({
            fieldKey: 'image',
            label: '图片',
            fieldType: 'image',
            value: ['image-secret-1'],
            sortOrder: 12,
          }),
          formValue({
            fieldKey: 'unknown',
            label: '未知',
            fieldType: 'weird_type',
            value: { nested: true },
            sortOrder: 13,
          }),
          formValue({ fieldKey: 'empty', label: '空值', fieldType: 'text', value: null, sortOrder: 14 }),
        ]),
      ],
    );

    expect(headerValues(table).slice(7)).toEqual([
      '出差 · 文本',
      '出差 · 日期',
      '出差 · 数字',
      '出差 · 坏数字',
      '出差 · 单选',
      '出差 · 单选无快照',
      '出差 · 多选',
      '出差 · 多选无快照',
      '出差 · 人员',
      '出差 · 人员无快照',
      '出差 · 文件',
      '出差 · 图片',
      '出差 · 未知',
      '出差 · 空值',
    ]);
    const row = cellValues(table)[0].slice(7);
    expect(row).toEqual([
      '文本值',
      '2026-12-19',
      42,
      'NaN',
      '选项A',
      'key_b',
      '甲、乙',
      'c、d',
      '张三（E001）、李四（E002）',
      'employee-1、employee-2',
      '2 个附件',
      '1 个附件',
      '{"nested":true}',
      null,
    ]);
    expect(table.rows[0][7 + 2]).toEqual({ value: 42, type: Number });
    expect(JSON.stringify(row)).not.toContain('file-secret');
    expect(JSON.stringify(row)).not.toContain('image-secret');
  });

  it('enforces the dynamic column and data cell limits before rendering', () => {
    const makeValues = (count: number) =>
      Array.from({ length: count }, (_, index) =>
        formValue({ fieldKey: `f${index}`, label: `字段${index}`, sortOrder: index + 1 }),
      );
    const allowedColumns = buildPresenceBoardExportTable(
      [awayEntry({ formRecordId: 'form-001' })],
      allColumnsOptions({ includeFormFields: true }),
      [formRecord('form-001', makeValues(PRESENCE_EXPORT_MAX_DYNAMIC_COLUMNS))],
    );
    expect(allowedColumns.formColumns).toHaveLength(100);
    expect(allowedColumns.header).toHaveLength(107);

    let columnError: unknown;
    try {
      buildPresenceBoardExportTable(
        [awayEntry({ formRecordId: 'form-001' })],
        allColumnsOptions({ includeFormFields: true }),
        [formRecord('form-001', makeValues(101))],
      );
    } catch (error) {
      columnError = error;
    }
    expect(columnError).toBeInstanceOf(ApiError);
    expect(columnError).toMatchObject({
      code: 'PRESENCE_EXPORT_COLUMN_LIMIT_EXCEEDED',
      status: 413,
      details: { limit: 100 },
    });

    const tenThousandRows = Array.from({ length: 10_000 }, (_, index) =>
      entry({ userId: `user-${index}`, employeeNo: `E${index}`, userName: `Name ${index}` }),
    );
    tenThousandRows[0] = awayEntry({ userId: 'user-0', employeeNo: 'E0', userName: 'Name 0', formRecordId: 'form-001' });
    const exactlyAtLimit = buildPresenceBoardExportTable(
      tenThousandRows,
      allColumnsOptions({ includeFormFields: true }),
      [formRecord('form-001', makeValues(43), { subjectId: 'user-0' })],
    );
    expect(exactlyAtLimit.formColumns).toHaveLength(43);
    expect(exactlyAtLimit.rows).toHaveLength(10_000);
    expect(exactlyAtLimit.rows[0]).toHaveLength(50);
    expect(exactlyAtLimit.rows[9_999]).toHaveLength(50);
    expect(10_000 * 50).toBe(PRESENCE_EXPORT_MAX_CELLS);

    let cellError: unknown;
    try {
      buildPresenceBoardExportTable(
        tenThousandRows,
        allColumnsOptions({ includeFormFields: true }),
        [formRecord('form-001', makeValues(44), { subjectId: 'user-0' })],
      );
    } catch (error) {
      cellError = error;
    }
    expect(cellError).toBeInstanceOf(ApiError);
    expect(cellError).toMatchObject({
      code: 'PRESENCE_EXPORT_CELL_LIMIT_EXCEEDED',
      status: 413,
      details: { limit: 500_000 },
    });

    let rowError: unknown;
    try {
      buildPresenceBoardExportTable(
        [
          ...tenThousandRows,
          entry({ userId: 'user-overflow', employeeNo: 'EOVER', userName: 'Overflow' }),
        ],
        allColumnsOptions(),
      );
    } catch (error) {
      rowError = error;
    }
    expect(rowError).toBeInstanceOf(ApiError);
    expect(rowError).toMatchObject({
      code: 'PRESENCE_EXPORT_ROW_LIMIT_EXCEEDED',
      status: 413,
      details: { limit: 10_000 },
    });
  });

  it('measures every materialized base string field in UTF-8 bytes, including unselected remarks', () => {
    const items = [
      entry({
        userName: '张三',
        remark: '很长的备注'.repeat(1000),
        startAt: '2026-12-19T01:00:00.000Z',
        endAt: '2026-12-19T09:00:00.000Z',
        recordId: 'record-张三',
        formRecordId: 'form-张三',
      }),
      entry({ userId: 'user-002', employeeNo: 'E002', userName: 'Bob', departmentName: undefined }),
    ];
    const expected = items.reduce((total, item) => {
      for (const value of [
        item.userId,
        item.employeeNo,
        item.userName,
        item.departmentId,
        item.departmentName,
        item.status,
        item.statusLabel,
        item.startAt,
        item.endAt,
        item.remark,
        item.recordId,
        item.formRecordId,
      ]) {
        if (typeof value === 'string') {
          total += Buffer.byteLength(value, 'utf8');
        }
      }
      return total;
    }, 0);

    expect(measureBasePayloadBytes(items)).toBe(expected);
    expect(expected).toBeGreaterThan(Buffer.byteLength(items[0].remark ?? '', 'utf8'));
    expect(measureBasePayloadBytes(items)).toBeGreaterThan(
      (items[0].remark ?? '').length + (items[1].userName ?? '').length,
    );
    expect(measureBasePayloadBytes([])).toBe(0);
    const withoutRemark = measureBasePayloadBytes([entry({ remark: undefined })]);
    const withRemark = measureBasePayloadBytes([entry({ remark: '很长的备注'.repeat(1000) })]);
    expect(withRemark - withoutRemark).toBe(Buffer.byteLength('很长的备注'.repeat(1000), 'utf8'));
    const withNonStringField = { ...entry({ remark: undefined }), remark: 123 as unknown as string };
    expect(measureBasePayloadBytes([withNonStringField])).toBe(withoutRemark);
    const selectedOnlyName = buildPresenceBoardExportTable(
      items,
      { columns: ['userName'], includeFormFields: false },
    );
    expect(selectedOnlyName.rows[0]).toHaveLength(1);
    // Selecting fewer columns does not change the base accounting: the full row was loaded.
    expect(measureBasePayloadBytes(items)).toBe(expected);
  });

  it('writes real 10,000-row xlsx files and a 1,000-row multi-column workbook', async () => {
    const rows = Array.from({ length: 10_000 }, (_, index) =>
      awayEntry({
        userId: `user-${index}`,
        employeeNo: `E${String(index).padStart(5, '0')}`,
        userName: `员工${index}`,
        departmentName: '研发部',
        remark: `第 ${index} 行备注`,
        recordId: `record-${index}`,
        formRecordId: undefined,
      }),
    );
    const table = buildPresenceBoardExportTable(rows, allColumnsOptions());
    const startedAt = Date.now();
    const buffer = await renderPresenceBoardWorkbook(table);
    const elapsedMs = Date.now() - startedAt;
    expect(buffer.subarray(0, 2).toString('utf8')).toBe('PK');
    expect(buffer.length).toBeGreaterThan(10_000);
    const bigEntries = unzipSync(new Uint8Array(buffer));
    const bigSheetXml = strFromU8(bigEntries['xl/worksheets/sheet1.xml']);
    expect((bigSheetXml.match(/<row\b/g) ?? []).length).toBe(10_001);
    const bigRows = readWorkbookRows(buffer);
    expect(bigRows).toHaveLength(10_001);
    expect(bigRows[0]).toEqual([
      '姓名',
      '工号',
      '部门',
      '状态',
      '开始时间',
      '结束时间',
      '备注',
    ]);
    expect(bigRows[10_000]).toEqual([
      '员工9999',
      'E09999',
      '研发部',
      '出差',
      '2026-12-19T01:00:00.000Z',
      '2026-12-19T09:00:00.000Z',
      '第 9999 行备注',
    ]);
    console.log(
      `[workbook] 10000x7 bytes=${buffer.length} elapsedMs=${elapsedMs} payloadBytes=${measureBasePayloadBytes(rows)}`,
    );

    const multiRows = Array.from({ length: 1_000 }, (_, index) =>
      awayEntry({
        userId: `user-${index}`,
        employeeNo: `E${String(index).padStart(5, '0')}`,
        userName: `员工${index}`,
        departmentName: '研发部',
        remark: `第 ${index} 行备注`,
        recordId: `record-${index}`,
        formRecordId: index === 0 ? 'form-001' : undefined,
      }),
    );
    const values = Array.from({ length: 20 }, (_, index) =>
      formValue({
        fieldKey: `field_${index}`,
        label: `字段${index}`,
        value: `值-${index}`,
        sortOrder: index + 1,
      }),
    );
    const multiTable = buildPresenceBoardExportTable(
      multiRows,
      allColumnsOptions({ includeFormFields: true }),
      [formRecord('form-001', values, { subjectId: 'user-0' })],
    );
    expect(multiTable.formColumns).toHaveLength(20);
    expect(multiTable.header).toHaveLength(27);
    const multiStartedAt = Date.now();
    const multiBuffer = await renderPresenceBoardWorkbook(multiTable);
    const multiElapsedMs = Date.now() - multiStartedAt;
    expect(multiBuffer.subarray(0, 2).toString('utf8')).toBe('PK');
    expect(multiBuffer.length).toBeGreaterThan(10_000);
    console.log(
      `[workbook] 1000x27 bytes=${multiBuffer.length} elapsedMs=${multiElapsedMs} payloadBytes=${measureBasePayloadBytes(multiRows)}`,
    );
  });

  it('writes a valid header-only xlsx for an empty board', async () => {
    const table = buildPresenceBoardExportTable([], allColumnsOptions({ includeFormFields: true }), [
      formRecord('form-001', [formValue()]),
    ]);
    expect(table.rows).toEqual([]);
    expect(headerValues(table)).toEqual([
      '姓名',
      '工号',
      '部门',
      '状态',
      '开始时间',
      '结束时间',
      '备注',
    ]);

    const buffer = await renderPresenceBoardWorkbook(table);
    expect(buffer.subarray(0, 2).toString('utf8')).toBe('PK');
    const entries = unzipSync(new Uint8Array(buffer));
    for (const required of [
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
      'xl/sharedStrings.xml',
    ]) {
      expect(entries[required], `missing OOXML entry ${required}`).toBeDefined();
      expectWellFormedXml(strFromU8(entries[required]), required);
    }
    const rows = readWorkbookRows(buffer);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual(['姓名', '工号', '部门', '状态', '开始时间', '结束时间', '备注']);
  });
});
