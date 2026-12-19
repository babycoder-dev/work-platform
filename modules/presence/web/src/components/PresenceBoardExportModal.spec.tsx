import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PresenceBoardExportModal } from './PresenceBoardExportModal';

const BASE_LABELS = ['姓名', '工号', '部门', '状态', '开始时间', '结束时间', '备注'];

function renderModal(overrides: Partial<Parameters<typeof PresenceBoardExportModal>[0]> = {}) {
  const onClose = vi.fn();
  const onExport = vi.fn(async () => undefined);
  const view = render(
    <PresenceBoardExportModal onClose={onClose} onExport={onExport} open {...overrides} />,
  );
  return { ...view, onClose, onExport };
}

describe('PresenceBoardExportModal', () => {
  it('renders the exact copy, selects all seven base columns by default, and leaves forms unchecked', () => {
    renderModal();

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('导出在位看板')).toBeInTheDocument();
    expect(
      screen.getByText('将按当前看板可见范围导出；列可自选，单次最多 10,000 行。'),
    ).toBeInTheDocument();
    expect(screen.getByText('仅导出你有权查看的填报内容；无权查看的记录该部分留空。')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '取消' })).toBeEnabled();
    expect(screen.getByRole('button', { name: '开始导出' })).toBeEnabled();

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(8);
    for (const label of BASE_LABELS) {
      expect(screen.getByRole('checkbox', { name: label })).toBeChecked();
    }
    expect(screen.getByRole('checkbox', { name: '包含状态填报字段' })).not.toBeChecked();
    expect(screen.queryByText('至少选择一列基础列')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps other columns when one is unchecked and disables submit when none are selected', async () => {
    const user = userEvent.setup();
    const { onExport } = renderModal();

    await user.click(screen.getByRole('checkbox', { name: '备注' }));
    expect(screen.getByRole('checkbox', { name: '备注' })).not.toBeChecked();
    for (const label of BASE_LABELS.filter((candidate) => candidate !== '备注')) {
      expect(screen.getByRole('checkbox', { name: label })).toBeChecked();
    }

    for (const label of BASE_LABELS.filter((candidate) => candidate !== '备注')) {
      await user.click(screen.getByRole('checkbox', { name: label }));
    }

    expect(screen.getByRole('button', { name: '开始导出' })).toBeDisabled();
    expect(screen.getByText('至少选择一列基础列')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '开始导出' }));
    expect(onExport).not.toHaveBeenCalled();

    await user.click(screen.getByRole('checkbox', { name: '姓名' }));
    expect(screen.getByRole('button', { name: '开始导出' })).toBeEnabled();
    expect(screen.queryByText('至少选择一列基础列')).not.toBeInTheDocument();
  });

  it('submits the fixed column order and includeFormFields as a boolean', async () => {
    const user = userEvent.setup();
    const { onExport } = renderModal();

    await user.click(screen.getByRole('checkbox', { name: '开始时间' }));
    await user.click(screen.getByRole('checkbox', { name: '备注' }));
    await user.click(screen.getByRole('checkbox', { name: '包含状态填报字段' }));
    await user.click(screen.getByRole('button', { name: '开始导出' }));

    await waitFor(() =>
      expect(onExport).toHaveBeenCalledWith({
        columns: ['userName', 'employeeNo', 'departmentName', 'statusLabel', 'endAt'],
        includeFormFields: true,
      }),
    );
    expect(onExport).toHaveBeenCalledTimes(1);
  });

  it('disables every choice and close during export and shows the exporting label', async () => {
    const user = userEvent.setup();
    let resolveExport!: () => void;
    const onExport = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveExport = resolve;
        }),
    );
    const { onClose } = renderModal({ onExport });

    await user.click(screen.getByRole('button', { name: '开始导出' }));

    expect(onExport).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: '导出中…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '取消' })).toBeDisabled();
    for (const checkbox of screen.getAllByRole('checkbox')) {
      expect(checkbox).toBeDisabled();
    }
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: '导出中…' }));
    expect(onExport).toHaveBeenCalledTimes(1);

    resolveExport();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '开始导出' })).toBeEnabled(),
    );
  });

  it('shows the server message inline, keeps the selection, and clears the error on retry', async () => {
    const user = userEvent.setup();
    const onExport = vi
      .fn()
      .mockRejectedValueOnce(new Error('导出范围超过 10000 行上限'))
      .mockResolvedValueOnce(undefined);
    const { onClose } = renderModal({ onExport });

    await user.click(screen.getByRole('checkbox', { name: '备注' }));
    await user.click(screen.getByRole('button', { name: '开始导出' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('导出范围超过 10000 行上限');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox', { name: '备注' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: '姓名' })).toBeChecked();
    expect(screen.getByRole('button', { name: '开始导出' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: '开始导出' }));
    await waitFor(() => expect(onExport).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('calls onClose from cancel, and resets to defaults every time it re-opens', async () => {
    const user = userEvent.setup();
    const { onClose, rerender, onExport } = renderModal();

    await user.click(screen.getByRole('checkbox', { name: '备注' }));
    await user.click(screen.getByRole('checkbox', { name: '包含状态填报字段' }));
    await user.click(screen.getByRole('button', { name: '取消' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <PresenceBoardExportModal onClose={onClose} onExport={onExport} open={false} />,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    rerender(<PresenceBoardExportModal onClose={onClose} onExport={onExport} open />);
    for (const label of BASE_LABELS) {
      expect(screen.getByRole('checkbox', { name: label })).toBeChecked();
    }
    expect(screen.getByRole('checkbox', { name: '包含状态填报字段' })).not.toBeChecked();
  });
});
