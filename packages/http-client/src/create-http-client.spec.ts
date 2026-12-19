import { ApiError } from '@work/errors';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHttpClient } from './create-http-client';

describe('createHttpClient stream', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('streams SSE frames with bearer auth and keeps token out of the URL', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encode('data: {"type":"notification.created"}\n\n'));
        controller.enqueue(encode('data: {"type":"notification.created"}\n\n'));
        controller.close();
      },
    });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(response(stream));
    const onMessage = vi.fn();
    const onOpen = vi.fn();

    createHttpClient({
      baseUrl: 'https://example.test/api/notification/',
      getAccessToken: () => 'secret-token',
    }).stream('stream', { onMessage, onOpen });

    await vi.waitFor(() => expect(onMessage).toHaveBeenCalledTimes(2));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe('https://example.test/api/notification/stream');
    expect(url.toString()).not.toContain('secret-token');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer secret-token');
    expect((init.headers as Record<string, string>).Accept).toBe('text/event-stream');
    expect(onMessage).toHaveBeenNthCalledWith(1, { type: 'notification.created' });
  });

  it('does not call onError when the handle is closed', async () => {
    let controllerRef!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controllerRef = controller;
      },
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response(stream));
    const onMessage = vi.fn();
    const onError = vi.fn();

    const handle = createHttpClient({
      baseUrl: 'https://example.test/api/notification/',
      getAccessToken: () => 'secret-token',
    }).stream('stream', { onMessage, onError });

    await vi.waitFor(() => expect(controllerRef).toBeDefined());
    handle.close();
    controllerRef.enqueue(encode('data: {"type":"notification.created"}\n\n'));

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onMessage).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('calls onUnauthorized on 401', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 401 }));
    const onUnauthorized = vi.fn();
    const onError = vi.fn();

    createHttpClient({
      baseUrl: 'https://example.test/api/notification/',
      getAccessToken: () => 'secret-token',
      onUnauthorized,
    }).stream('stream', { onMessage: vi.fn(), onError });

    await vi.waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('calls onError for stream read failures', async () => {
    const stream = new ReadableStream<Uint8Array>({
      pull() {
        throw new Error('reader failed');
      },
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response(stream));
    const onError = vi.fn();

    createHttpClient({
      baseUrl: 'https://example.test/api/notification/',
      getAccessToken: () => 'secret-token',
    }).stream('stream', { onMessage: vi.fn(), onError });

    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(onError.mock.calls[0][0]).toBeInstanceOf(Error);
  });

  it('removes the external abort listener when closed', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start() {
        // Keep the stream open until the handle is closed.
      },
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response(stream));
    const externalController = new AbortController();
    const addEventListener = vi.spyOn(externalController.signal, 'addEventListener');
    const removeEventListener = vi.spyOn(externalController.signal, 'removeEventListener');

    const handle = createHttpClient({
      baseUrl: 'https://example.test/api/notification/',
      getAccessToken: () => 'secret-token',
    }).stream('stream', { onMessage: vi.fn(), signal: externalController.signal });

    await vi.waitFor(() => expect(addEventListener).toHaveBeenCalledWith('abort', expect.any(Function), { once: true }));
    handle.close();

    expect(removeEventListener).toHaveBeenCalledWith('abort', addEventListener.mock.calls[0][1]);
  });
});

describe('createHttpClient download', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('downloads a binary response with auth, tenant, trace, query, and caller Accept headers', async () => {
    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0xff, 0x00]);
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(bytes, {
        status: 200,
        headers: {
          'Content-Type': 'Application/PDF; charset=utf-8',
          'Content-Disposition':
            'attachment; filename="fallback.bin"; filename*=UTF-8\'\'%E5%9C%A8%E4%BD%8D%E7%9C%8B%E6%9D%BF.xlsx',
        },
      }),
    );

    const result = await createHttpClient({
      baseUrl: 'https://example.test/api/presence/',
      getAccessToken: () => 'secret-token',
      getTenantId: () => 'tenant-001',
    }).download('board/export', {
      query: { columns: 'userName,remark', includeFormFields: 'true', ignored: undefined },
      headers: { Accept: 'application/vnd.example+json' },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe(
      'https://example.test/api/presence/board/export?columns=userName%2Cremark&includeFormFields=true',
    );
    expect(url.toString()).not.toContain('secret-token');
    expect(init.method).toBe('GET');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer secret-token');
    expect(headers['X-Tenant-Id']).toBe('tenant-001');
    expect(headers['X-Trace-Id']).toEqual(expect.any(String));
    expect(headers.Accept).toBe('application/vnd.example+json');
    expect(headers['Content-Type']).toBeUndefined();
    expect(new Uint8Array(await result.blob.arrayBuffer())).toEqual(bytes);
    expect(result.contentType).toBe('application/pdf');
    expect(result.filename).toBe('在位看板.xlsx');
  });

  it('falls back to a quoted filename and sanitizes path separators and control characters', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('file', {
        status: 200,
        headers: {
          'Content-Disposition':
            'attachment; filename="../dir\\..\\evil\u0007 name.xlsx"',
        },
      }),
    );

    const result = await createHttpClient({
      baseUrl: 'https://example.test/api/',
      getAccessToken: () => 'token',
    }).download('file');

    expect(result.filename).toBe('evil name.xlsx');
  });

  it('returns undefined filename for missing or malformed headers', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('file', { status: 200 }))
      .mockResolvedValueOnce(
        new Response('file', {
          status: 200,
          headers: { 'Content-Disposition': 'attachment; filename*=UTF-8\'\'%E0%A4%A' },
        }),
      )
      .mockResolvedValueOnce(
        new Response('file', {
          status: 200,
          headers: { 'Content-Disposition': 'attachment; filename=".."' },
        }),
      );

    const client = createHttpClient({
      baseUrl: 'https://example.test/api/',
      getAccessToken: () => 'token',
    });

    await expect(client.download('one')).resolves.toMatchObject({ filename: undefined });
    await expect(client.download('two')).resolves.toMatchObject({ filename: undefined });
    await expect(client.download('three')).resolves.toMatchObject({ filename: undefined });
  });

  it('throws ApiError with the server envelope for non-2xx JSON responses', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          code: 'PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED',
          message: '导出数据超过上限',
          traceId: 'trace-server',
          details: { limit: 67108864, usedBytes: 70000000, stage: 'base' },
        }),
        { status: 413, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const error = await createHttpClient({
      baseUrl: 'https://example.test/api/',
      getAccessToken: () => 'token',
    })
      .download('board/export')
      .catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: 'PRESENCE_EXPORT_PAYLOAD_LIMIT_EXCEEDED',
      message: '导出数据超过上限',
      traceId: 'trace-server',
      status: 413,
      details: { limit: 67108864, usedBytes: 70000000, stage: 'base' },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('calls onUnauthorized on 401 and still throws an ApiError', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: false, code: 'HTTP_401', message: '未认证' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const onUnauthorized = vi.fn();

    const error = await createHttpClient({
      baseUrl: 'https://example.test/api/',
      getAccessToken: () => 'expired',
      onUnauthorized,
    })
      .download('board/export')
      .catch((reason: unknown) => reason);

    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'HTTP_401', status: 401 });
  });

  it('falls back to COMMON_HTTP_ERROR for non-JSON proxy error bodies without reading a blob', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('<html>Bad Gateway</html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html' },
      }),
    );

    const error = await createHttpClient({
      baseUrl: 'https://example.test/api/',
      getAccessToken: () => 'token',
    })
      .download('board/export')
      .catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'COMMON_HTTP_ERROR', status: 502 });
  });
});

function encode(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function response(body: ReadableStream<Uint8Array>): Response {
  return new Response(body, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });
}
