import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  PRESENCE_EXPORT_XLSX_MIME,
  type PresenceBoardEntryDto,
} from '@work/presence-contract';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetPresenceRuntimeForTest, setPresenceRuntime } from '../runtime';
import PresenceBoardPage from './PresenceBoardPage';

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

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

describe('PresenceBoardPage', () => {
  const get = vi.fn();
  const download = vi.fn();

  beforeEach(() => {
    get.mockReset();
    download.mockReset();
    URL.createObjectURL = vi.fn(() => 'blob:presence-board-export');
    URL.revokeObjectURL = vi.fn();
    setPresenceRuntime({
      currentUser: { id: 'user-001' } as never,
      createHttpClient: () =>
        ({
          get,
          post: vi.fn(),
          patch: vi.fn(),
          put: vi.fn(),
          delete: vi.fn(),
          download,
        }) as never,
    });
  });

  afterEach(() => {
    __resetPresenceRuntimeForTest();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it('renders roster rows with default status, realtime departments, and server labels', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    get.mockResolvedValueOnce({
      items: [
        entry(),
        entry({ userId: 'user-002', employeeNo: 'E002', userName: 'Bob', departmentName: '产品' }),
        entry({
          userId: 'user-003',
          employeeNo: 'E003',
          userName: 'Carol',
          departmentName: '客户成功',
          status: 'business_trip',
          statusLabel: '出差',
          isDefault: false,
          startAt: '2026-05-26T01:00:00.000Z',
          endAt: '2026-05-26T09:00:00.000Z',
          remark: '客户拜访',
          recordId: 'record-003',
        }),
        entry({
          userId: 'user-004',
          employeeNo: 'E004',
          userName: 'Dora',
          departmentName: '战略',
          status: 'client_visit',
          statusLabel: '客户驻场',
          isDefault: false,
          startAt: '2026-05-26T02:00:00.000Z',
          recordId: 'record-004',
        }),
      ],
    });

    render(<PresenceBoardPage />);

    await waitFor(() => expect(screen.getByText('Dora')).toBeInTheDocument());
    expect(screen.getByText('E001')).toBeInTheDocument();
    expect(screen.getByText('客户成功')).toBeInTheDocument();
    expect(screen.getByText('客户驻场')).toBeInTheDocument();
    const rows = screen.getAllByRole('row');
    expect(within(rows[1]).getAllByRole('cell')[3]).toHaveTextContent('—');
    expect(within(rows[2]).getAllByRole('cell')[3]).toHaveTextContent('—');
    expect(screen.getByText('客户拜访')).toBeInTheDocument();
    expect(screen.getByText('在岗 2 / 离岗 2')).toBeInTheDocument();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('renders the empty roster state', async () => {
    get.mockResolvedValueOnce({ items: [] });

    render(<PresenceBoardPage />);

    expect(await screen.findByText('暂无可见成员')).toBeInTheDocument();
  });

  it('renders an error state when loading fails', async () => {
    get.mockRejectedValueOnce(new Error('boom'));

    render(<PresenceBoardPage />);

    expect(await screen.findByText('boom')).toBeInTheDocument();
  });

  it('reloads the roster when refreshed', async () => {
    get
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValueOnce({ items: [entry({ userName: 'Bob', userId: 'user-002' })] });
    render(<PresenceBoardPage />);

    await screen.findByText('暂无可见成员');
    await userEvent.click(screen.getByRole('button', { name: '刷新' }));

    expect(await screen.findByText('Bob')).toBeInTheDocument();
  });

  it('opens the export modal, downloads the blob with the server filename, closes it, and shows a toast', async () => {
    const user = userEvent.setup();
    get.mockResolvedValueOnce({ items: [entry()] });
    const blob = new Blob(['fake-xlsx-bytes'], { type: PRESENCE_EXPORT_XLSX_MIME });
    download.mockResolvedValueOnce({
      blob,
      filename: 'presence-board-2026-12-19.xlsx',
      contentType: PRESENCE_EXPORT_XLSX_MIME,
    });
    let clickedDownload: string | null = null;
    let clickedHref: string | null = null;
    let anchorConnectedDuringClick = false;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      const anchor = document.querySelector('a[download]');
      clickedDownload = anchor?.getAttribute('download') ?? null;
      clickedHref = anchor?.getAttribute('href') ?? null;
      anchorConnectedDuringClick = anchor?.isConnected ?? false;
    });

    render(<PresenceBoardPage />);
    await screen.findByText('Alice');

    await user.click(screen.getByRole('button', { name: '导出 Excel' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '开始导出' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: '开始导出' }));

    await waitFor(() => expect(download).toHaveBeenCalledTimes(1));
    expect(download).toHaveBeenCalledWith('board/export', {
      query: {
        columns: 'userName,employeeNo,departmentName,statusLabel,startAt,endAt,remark',
        includeFormFields: 'false',
      },
      headers: { Accept: PRESENCE_EXPORT_XLSX_MIME },
    });
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    expect(clickedDownload).toBe('presence-board-2026-12-19.xlsx');
    expect(clickedHref).toBe('blob:presence-board-export');
    expect(anchorConnectedDuringClick).toBe(true);
    await waitFor(() => expect(document.querySelector('a[download]')).toBeNull());

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('导出文件已生成')).toBeInTheDocument();
    await waitFor(() =>
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:presence-board-export'),
    );
  });

  it('falls back to presence-board.xlsx when the download has no filename', async () => {
    const user = userEvent.setup();
    get.mockResolvedValueOnce({ items: [entry()] });
    download.mockResolvedValueOnce({
      blob: new Blob(['fake-xlsx-bytes'], { type: PRESENCE_EXPORT_XLSX_MIME }),
      contentType: PRESENCE_EXPORT_XLSX_MIME,
    });
    let clickedDownload: string | null = null;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      clickedDownload =
        document.querySelector('a[download]')?.getAttribute('download') ?? null;
    });

    render(<PresenceBoardPage />);
    await screen.findByText('Alice');
    await user.click(screen.getByRole('button', { name: '导出 Excel' }));
    await user.click(screen.getByRole('button', { name: '开始导出' }));

    await waitFor(() => expect(clickedDownload).toBe('presence-board.xlsx'));
    await waitFor(() => expect(screen.getByText('导出文件已生成')).toBeInTheDocument());
  });

  it('keeps the modal open and shows server errors for 413 and 401 without downloading', async () => {
    const user = userEvent.setup();
    get.mockResolvedValueOnce({ items: [entry()] });
    download
      .mockRejectedValueOnce(new Error('导出范围超过 10000 行上限'))
      .mockRejectedValueOnce(new Error('未认证'));
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click');

    render(<PresenceBoardPage />);
    await screen.findByText('Alice');
    await user.click(screen.getByRole('button', { name: '导出 Excel' }));

    await user.click(screen.getByRole('button', { name: '开始导出' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('导出范围超过 10000 行上限');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(clickSpy).not.toHaveBeenCalled();
    expect(screen.queryByText('导出文件已生成')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '开始导出' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('未认证'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});
