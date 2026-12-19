import { useEffect, useState } from 'react';
import { Button, Checkbox, Modal } from '@work/ui';
import {
  PRESENCE_EXPORT_BASE_COLUMNS,
  PRESENCE_EXPORT_COLUMN_LABELS,
  type PresenceBoardExportOptions,
  type PresenceExportColumn,
} from '@work/presence-contract';

const ALL_COLUMNS: PresenceExportColumn[] = [...PRESENCE_EXPORT_BASE_COLUMNS];

export interface PresenceBoardExportModalProps {
  open: boolean;
  onClose: () => void;
  onExport: (options: PresenceBoardExportOptions) => Promise<void>;
}

export function PresenceBoardExportModal({
  open,
  onClose,
  onExport,
}: PresenceBoardExportModalProps) {
  const [selected, setSelected] = useState<PresenceExportColumn[]>(ALL_COLUMNS);
  const [includeFormFields, setIncludeFormFields] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!open) {
      return;
    }
    setSelected([...ALL_COLUMNS]);
    setIncludeFormFields(false);
    setExporting(false);
    setError(undefined);
  }, [open]);

  const hasColumns = selected.length > 0;

  function toggleColumn(column: PresenceExportColumn, checked: boolean) {
    setSelected((current) =>
      checked
        ? ALL_COLUMNS.filter((candidate) => candidate === column || current.includes(candidate))
        : current.filter((candidate) => candidate !== column),
    );
  }

  function guardedClose() {
    if (exporting) {
      return;
    }
    onClose();
  }

  async function submit() {
    if (exporting || !hasColumns) {
      return;
    }
    setExporting(true);
    setError(undefined);
    try {
      await onExport({ columns: [...selected], includeFormFields });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '导出失败');
    } finally {
      setExporting(false);
    }
  }

  return (
    <Modal
      description="将按当前看板可见范围导出；列可自选，单次最多 10,000 行。"
      footer={
        <>
          <Button disabled={exporting} onClick={guardedClose}>
            取消
          </Button>
          <Button
            disabled={exporting || !hasColumns}
            onClick={() => void submit()}
            variant="primary"
          >
            {exporting ? '导出中…' : '开始导出'}
          </Button>
        </>
      }
      onClose={guardedClose}
      open={open}
      title="导出在位看板"
    >
      <div className="presence-board__export-options">
        <div aria-label="基础列" className="presence-board__export-group" role="group">
          <p className="presence-board__export-group-title">基础列</p>
          <div className="presence-board__export-columns">
            {ALL_COLUMNS.map((column) => (
              <Checkbox
                checked={selected.includes(column)}
                disabled={exporting}
                key={column}
                label={PRESENCE_EXPORT_COLUMN_LABELS[column]}
                onChange={(event) => toggleColumn(column, event.target.checked)}
              />
            ))}
          </div>
        </div>
        <div className="presence-board__export-group">
          <Checkbox
            checked={includeFormFields}
            disabled={exporting}
            label="包含状态填报字段"
            onChange={(event) => setIncludeFormFields(event.target.checked)}
          />
          <p className="presence-board__export-hint">
            仅导出你有权查看的填报内容；无权查看的记录该部分留空。
          </p>
        </div>
        {!hasColumns ? (
          <p className="presence-board__export-warning">至少选择一列基础列</p>
        ) : null}
        {error ? (
          <p className="presence-board__export-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
