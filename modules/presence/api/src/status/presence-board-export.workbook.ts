import { ApiError } from '@work/errors';
import {
  PRESENCE_EXPORT_BASE_COLUMNS,
  PRESENCE_EXPORT_COLUMN_LABELS,
  PRESENCE_EXPORT_MAX_CELLS,
  PRESENCE_EXPORT_MAX_DYNAMIC_COLUMNS,
  PRESENCE_EXPORT_MAX_ROWS,
  type PresenceBoardEntryDto,
  type PresenceBoardExportOptions,
  type PresenceExportColumn,
} from '@work/presence-contract';
import writeXlsxFile, { type Row } from 'write-excel-file/node';
import type {
  PresenceFormsLinkRecordView,
  PresenceFormsLinkValueView,
} from '../forms-link/presence-forms-link.port';

export interface PresenceBoardExportCellText {
  value: string;
  type: StringConstructor;
}

export interface PresenceBoardExportCellNumber {
  value: number;
  type: NumberConstructor;
}

export type PresenceBoardExportCell = PresenceBoardExportCellText | PresenceBoardExportCellNumber;

export interface PresenceBoardExportFormColumn {
  slotKey: string;
  fieldKey: string;
  /** Actual output header, including the `<statusLabel> · ` prefix. */
  label: string;
}

export interface PresenceBoardExportTable {
  header: PresenceBoardExportCell[];
  rows: Array<Array<PresenceBoardExportCell | null>>;
  columnWidths: number[];
  wrapColumns: boolean[];
  formColumns: PresenceBoardExportFormColumn[];
}

const BASE_COLUMN_WIDTHS: Record<PresenceExportColumn, number> = {
  userName: 16,
  employeeNo: 14,
  departmentName: 20,
  statusLabel: 14,
  startAt: 24,
  endAt: 24,
  remark: 40,
};
const FORM_COLUMN_WIDTH = 24;

const BASE_PAYLOAD_STRING_FIELDS = [
  'userId',
  'employeeNo',
  'userName',
  'departmentId',
  'departmentName',
  'status',
  'statusLabel',
  'startAt',
  'endAt',
  'remark',
  'recordId',
  'formRecordId',
] as const;

/**
 * Removes XML 1.0 illegal control characters (keeping tab/LF/CR) and prefixes a
 * single quote when a spreadsheet application could interpret the text as a
 * formula. All user-controlled text goes through this before becoming a string cell.
 */
export function sanitizeSpreadsheetText(raw: string): string {
  let cleaned = '';
  for (const character of raw) {
    const code = character.codePointAt(0) ?? 0;
    const illegalXmlControl =
      code <= 0x08 || code === 0x0b || code === 0x0c || (code >= 0x0e && code <= 0x1f);
    if (!illegalXmlControl) {
      cleaned += character;
    }
  }
  if (cleaned.length === 0) {
    return '';
  }
  if (/^[\t\r]/.test(cleaned) || /^\s*[=+\-@]/.test(cleaned)) {
    return `'${cleaned}`;
  }
  return cleaned;
}

/**
 * Sums the UTF-8 bytes of every string field of the materialized board rows.
 * Unselected columns (notably the complete `remark`) are still counted because
 * the rows were already loaded from the repository.
 */
export function measureBasePayloadBytes(items: readonly PresenceBoardEntryDto[]): number {
  let total = 0;
  for (const item of items) {
    for (const field of BASE_PAYLOAD_STRING_FIELDS) {
      const value = item[field];
      if (typeof value === 'string') {
        total += Buffer.byteLength(value, 'utf8');
      }
    }
  }
  return total;
}

export function buildPresenceBoardExportTable(
  items: readonly PresenceBoardEntryDto[],
  options: PresenceBoardExportOptions,
  records: readonly PresenceFormsLinkRecordView[] = [],
): PresenceBoardExportTable {
  if (items.length > PRESENCE_EXPORT_MAX_ROWS) {
    throw new ApiError(
      'PRESENCE_EXPORT_ROW_LIMIT_EXCEEDED',
      `导出范围超过 ${PRESENCE_EXPORT_MAX_ROWS} 行上限`,
      { status: 413, details: { limit: PRESENCE_EXPORT_MAX_ROWS } },
    );
  }

  const selectedColumns = PRESENCE_EXPORT_BASE_COLUMNS.filter((column) =>
    options.columns.includes(column),
  );

  const rowRecords = new Map<number, PresenceFormsLinkRecordView>();
  if (options.includeFormFields) {
    const recordById = new Map<string, PresenceFormsLinkRecordView>();
    for (const record of records) {
      if (!record || typeof record.recordId !== 'string' || record.recordId.length === 0) continue;
      if (typeof record.slotKey !== 'string' || !record.slotKey.startsWith('presence.status.')) {
        continue;
      }
      // Duplicate record ids are dropped; the first occurrence wins.
      if (recordById.has(record.recordId)) continue;
      recordById.set(record.recordId, record);
    }
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (item.isDefault || typeof item.formRecordId !== 'string') continue;
      const record = recordById.get(item.formRecordId);
      if (!record) continue;
      // Complete pairing: both the subject and the status slot must agree with the row.
      if (record.subjectId !== item.userId) continue;
      if (record.slotKey !== `presence.status.${item.status}`) continue;
      rowRecords.set(index, record);
    }
  }

  const formColumns: PresenceBoardExportFormColumn[] = [];
  const columnKeys: string[] = [];
  const columnIndexByKey = new Map<string, number>();
  const rowValueMaps = new Map<number, Map<string, PresenceFormsLinkValueView>>();

  if (options.includeFormFields) {
    for (let index = 0; index < items.length; index += 1) {
      const record = rowRecords.get(index);
      if (!record) continue;
      const item = items[index];
      const sortedValues = [...(record.values ?? [])].sort(
        (left, right) =>
          left.sortOrder - right.sortOrder ||
          (left.fieldKey < right.fieldKey ? -1 : left.fieldKey > right.fieldKey ? 1 : 0),
      );
      const valueMap = new Map<string, PresenceFormsLinkValueView>();
      for (const value of sortedValues) {
        if (!value || typeof value.fieldKey !== 'string' || value.fieldKey.length === 0) continue;
        const identity = `${record.slotKey}\u0000${value.fieldKey}`;
        if (valueMap.has(identity)) continue;
        valueMap.set(identity, value);
        if (columnIndexByKey.has(identity)) continue;
        if (formColumns.length >= PRESENCE_EXPORT_MAX_DYNAMIC_COLUMNS) {
          throw new ApiError(
            'PRESENCE_EXPORT_COLUMN_LIMIT_EXCEEDED',
            `导出动态字段超过 ${PRESENCE_EXPORT_MAX_DYNAMIC_COLUMNS} 列上限`,
            { status: 413, details: { limit: PRESENCE_EXPORT_MAX_DYNAMIC_COLUMNS } },
          );
        }
        const fieldLabel =
          typeof value.label === 'string' && value.label.length > 0 ? value.label : value.fieldKey;
        const label = `${item.statusLabel} · ${fieldLabel}`;
        columnIndexByKey.set(identity, formColumns.length);
        columnKeys.push(identity);
        formColumns.push({ slotKey: record.slotKey, fieldKey: value.fieldKey, label });
      }
      rowValueMaps.set(index, valueMap);
    }
  }

  const cellCount = items.length * (selectedColumns.length + formColumns.length);
  if (cellCount > PRESENCE_EXPORT_MAX_CELLS) {
    throw new ApiError(
      'PRESENCE_EXPORT_CELL_LIMIT_EXCEEDED',
      `导出数据区超过 ${PRESENCE_EXPORT_MAX_CELLS} 个单元格上限`,
      { status: 413, details: { limit: PRESENCE_EXPORT_MAX_CELLS } },
    );
  }

  const header: PresenceBoardExportCell[] = [];
  const columnWidths: number[] = [];
  const wrapColumns: boolean[] = [];
  for (const column of selectedColumns) {
    header.push(requiredTextCell(PRESENCE_EXPORT_COLUMN_LABELS[column]));
    columnWidths.push(BASE_COLUMN_WIDTHS[column]);
    wrapColumns.push(column === 'remark');
  }
  for (const column of formColumns) {
    header.push(requiredTextCell(column.label));
    columnWidths.push(FORM_COLUMN_WIDTH);
    wrapColumns.push(true);
  }

  const rows = items.map((item, index): Array<PresenceBoardExportCell | null> => {
    const row: Array<PresenceBoardExportCell | null> = [];
    for (const column of selectedColumns) {
      row.push(textCell(baseColumnValue(item, column)));
    }
    const valueMap = rowValueMaps.get(index);
    for (const key of columnKeys) {
      const formValue = valueMap?.get(key);
      row.push(formValue === undefined ? null : formValueCell(formValue));
    }
    return row;
  });

  return { header, rows, columnWidths, wrapColumns, formColumns };
}

export async function renderPresenceBoardWorkbook(
  table: PresenceBoardExportTable,
): Promise<Buffer> {
  const sheetData: Row[] = [
    table.header.map((cell, index) => styleCell(cell, table.wrapColumns[index], true)),
    ...table.rows.map((row) =>
      row.map((cell, index) =>
        cell === null ? null : styleCell(cell, table.wrapColumns[index], false),
      ),
    ),
  ];
  return writeXlsxFile(sheetData, {
    sheet: '在位看板',
    columns: table.columnWidths.map((width) => ({ width })),
  }).toBuffer();
}

function styleCell(
  cell: PresenceBoardExportCell,
  wrap: boolean | undefined,
  bold: boolean,
): PresenceBoardExportCell & { wrap?: boolean; fontWeight?: 'bold' } {
  return {
    ...cell,
    ...(wrap ? { wrap: true } : {}),
    ...(bold ? { fontWeight: 'bold' as const } : {}),
  };
}

function baseColumnValue(
  item: PresenceBoardEntryDto,
  column: PresenceExportColumn,
): string | undefined {
  switch (column) {
    case 'userName':
      return item.userName;
    case 'employeeNo':
      return item.employeeNo;
    case 'departmentName':
      return item.departmentName;
    case 'statusLabel':
      return item.statusLabel;
    case 'startAt':
      return item.startAt;
    case 'endAt':
      return item.endAt;
    case 'remark':
      return item.remark;
  }
}

function requiredTextCell(raw: string): PresenceBoardExportCellText {
  return { value: sanitizeSpreadsheetText(raw), type: String };
}

function textCell(raw: string | undefined | null): PresenceBoardExportCellText | null {
  if (raw === undefined || raw === null || raw === '') {
    return null;
  }
  const value = sanitizeSpreadsheetText(raw);
  if (value === '') {
    return null;
  }
  return { value, type: String };
}

function numberCell(value: number): PresenceBoardExportCellNumber {
  return { value, type: Number };
}

function formValueCell(value: PresenceFormsLinkValueView): PresenceBoardExportCell | null {
  const fieldType = typeof value.fieldType === 'string' ? value.fieldType : '';
  switch (fieldType) {
    case 'text':
    case 'textarea':
    case 'date':
      return textCell(
        typeof value.value === 'string' ? value.value : stringifyUnknown(value.value),
      );
    case 'number':
      if (typeof value.value === 'number' && Number.isFinite(value.value)) {
        return numberCell(value.value);
      }
      return textCell(stringifyUnknown(value.value));
    case 'single_select': {
      const snapshot = value.displaySnapshot as { label?: unknown } | undefined;
      if (snapshot && typeof snapshot === 'object' && typeof snapshot.label === 'string') {
        return textCell(snapshot.label);
      }
      return textCell(stringifyUnknown(value.value));
    }
    case 'multi_select': {
      const rawKeys = Array.isArray(value.value)
        ? value.value.map((item) => stringifyUnknown(item))
        : [];
      if (Array.isArray(value.displaySnapshot) && value.displaySnapshot.length > 0) {
        const labels = value.displaySnapshot.map((item, index) => {
          if (item && typeof item === 'object' && typeof (item as { label?: unknown }).label === 'string') {
            return (item as { label: string }).label;
          }
          return rawKeys[index] ?? '';
        });
        return textCell(labels.join('、'));
      }
      return textCell(rawKeys.join('、'));
    }
    case 'employee': {
      const rawIds = Array.isArray(value.value)
        ? value.value.map((item) => stringifyUnknown(item))
        : [];
      if (Array.isArray(value.displaySnapshot) && value.displaySnapshot.length > 0) {
        const labels = value.displaySnapshot.map((item, index) => {
          if (item && typeof item === 'object') {
            const employee = item as { name?: unknown; employeeNo?: unknown; id?: unknown };
            const name = typeof employee.name === 'string' ? employee.name : undefined;
            const employeeNo =
              typeof employee.employeeNo === 'string' ? employee.employeeNo : undefined;
            if (name && employeeNo) return `${name}（${employeeNo}）`;
            if (name) return name;
            if (employeeNo) return employeeNo;
            if (typeof employee.id === 'string') return employee.id;
          }
          return rawIds[index] ?? '';
        });
        return textCell(labels.join('、'));
      }
      return textCell(rawIds.join('、'));
    }
    case 'file':
    case 'image':
      if (Array.isArray(value.value)) {
        return textCell(`${value.value.length} 个附件`);
      }
      return textCell(stringifyUnknown(value.value));
    default:
      return textCell(stringifyUnknown(value.value));
  }
}

function stringifyUnknown(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  try {
    const serialized = JSON.stringify(value);
    return serialized === undefined ? String(value) : serialized;
  } catch {
    return String(value);
  }
}
