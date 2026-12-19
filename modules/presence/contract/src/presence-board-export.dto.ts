export const PRESENCE_EXPORT_BASE_COLUMNS = [
  'userName',
  'employeeNo',
  'departmentName',
  'statusLabel',
  'startAt',
  'endAt',
  'remark',
] as const;

export type PresenceExportColumn = (typeof PRESENCE_EXPORT_BASE_COLUMNS)[number];

export const PRESENCE_EXPORT_COLUMN_LABELS: Record<PresenceExportColumn, string> = {
  userName: '姓名',
  employeeNo: '工号',
  departmentName: '部门',
  statusLabel: '状态',
  startAt: '开始时间',
  endAt: '结束时间',
  remark: '备注',
};

export const PRESENCE_EXPORT_MAX_ROWS = 10_000;
export const PRESENCE_EXPORT_MAX_DYNAMIC_COLUMNS = 100;
export const PRESENCE_EXPORT_MAX_CELLS = 500_000;
export const PRESENCE_EXPORT_MAX_PAYLOAD_BYTES = 64 * 1024 * 1024;
export const PRESENCE_EXPORT_XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface PresenceBoardExportOptions {
  columns: PresenceExportColumn[];
  includeFormFields: boolean;
}
