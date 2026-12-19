import { PayloadTooLargeException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { configurePlatformHttp } from '@work/nest-common';
import {
  PLATFORM_AUDIT_SERVICE,
  type PlatformAuditPort,
} from '@work/platform-contract';
import { PRESENCE_FORMS_LINK, type PresenceFormsLinkPort } from '@work/presence-api';
import { strFromU8, unzipSync } from 'fflate';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { GatewayModule } from './gateway.module';

const testUserPassword = ['M9', 'Export', '123', '!'].join('');
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const BASE_COLUMNS = [
  'userName',
  'employeeNo',
  'departmentName',
  'statusLabel',
  'startAt',
  'endAt',
  'remark',
];
const BASE_HEADERS = ['姓名', '工号', '部门', '状态', '开始时间', '结束时间', '备注'];

interface TestUser {
  id: string;
  account: string;
  employeeNo: string;
  token: string;
}

describe('presence board Excel export', () => {
  let app: INestApplication;
  let root: string;
  let suffix: string;
  let adminToken: string;
  let statusKey: string;
  let departmentOne: { id: string; name: string };
  let departmentTwo: { id: string; name: string };
  let d1A: TestUser;
  let d2B: TestUser;
  let d1C: TestUser;
  let departmentExportManager: TestUser;
  let companyExportManager: TestUser;
  let boardOnly: TestUser;
  let noBoard: TestUser;
  let selfExport: TestUser;
  const previousEnv: Record<string, string | undefined> = {};

  beforeAll(async () => {
    suffix = Date.now().toString();
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'work-presence-export-e2e-'));
    for (const key of [
      'PLATFORM_REPOSITORY_DRIVER',
      'FILES_REPOSITORY_DRIVER',
      'FORMS_REPOSITORY_DRIVER',
      'NOTIFICATION_REPOSITORY_DRIVER',
      'FILE_STORAGE_LOCAL_ROOT',
      'FILE_STORAGE_CLEANUP_INTERVAL_MS',
      'FILE_STORAGE_MIN_FREE_BYTES',
      'FILE_STORAGE_MIN_FREE_RATIO',
    ]) {
      previousEnv[key] = process.env[key];
    }
    process.env.PLATFORM_REPOSITORY_DRIVER = 'memory';
    process.env.FILES_REPOSITORY_DRIVER = 'memory';
    process.env.FORMS_REPOSITORY_DRIVER = 'memory';
    process.env.NOTIFICATION_REPOSITORY_DRIVER = 'memory';
    process.env.FILE_STORAGE_LOCAL_ROOT = root;
    process.env.FILE_STORAGE_CLEANUP_INTERVAL_MS = '0';
    process.env.FILE_STORAGE_MIN_FREE_BYTES = '1';
    process.env.FILE_STORAGE_MIN_FREE_RATIO = '0';

    const moduleRef = await Test.createTestingModule({ imports: [GatewayModule] }).compile();
    app = moduleRef.createNestApplication();
    configurePlatformHttp(app, { globalPrefix: 'api' });
    await app.init();

    adminToken = await login('admin', 'admin123');
    departmentOne = await createDepartment(`EXPORT-D1-${suffix}`, 'Export D1');
    departmentTwo = await createDepartment(`EXPORT-D2-${suffix}`, 'Export D2');

    d1A = await createUser({
      account: `export-d1-a-${suffix}`,
      departmentId: departmentOne.id,
      permissions: [
        'presence:status:create',
        'forms:record:submit',
        'forms:record:view',
        'forms:presence-definition:view',
      ],
      dataScope: 'self',
    });
    d2B = await createUser({
      account: `export-d2-b-${suffix}`,
      departmentId: departmentTwo.id,
      permissions: [
        'presence:status:create',
        'forms:record:submit',
        'forms:record:view',
        'forms:presence-definition:view',
      ],
      dataScope: 'self',
    });
    d1C = await createUser({
      account: `export-d1-c-${suffix}`,
      departmentId: departmentOne.id,
      permissions: [],
      dataScope: 'self',
    });
    departmentExportManager = await createUser({
      account: `export-dept-manager-${suffix}`,
      departmentId: departmentOne.id,
      permissions: ['presence:board:view', 'forms:record:view'],
      dataScope: 'department',
    });
    companyExportManager = await createUser({
      account: `export-company-manager-${suffix}`,
      departmentId: departmentOne.id,
      permissions: ['presence:board:view', 'forms:record:view'],
      dataScope: 'company',
    });
    boardOnly = await createUser({
      account: `export-board-only-${suffix}`,
      departmentId: departmentOne.id,
      permissions: ['presence:board:view'],
      dataScope: 'department',
    });
    noBoard = await createUser({
      account: `export-no-board-${suffix}`,
      departmentId: departmentOne.id,
      permissions: ['forms:record:view'],
      dataScope: 'department',
    });
    selfExport = await createUser({
      account: `export-self-${suffix}`,
      departmentId: departmentTwo.id,
      permissions: ['presence:board:view', 'forms:record:view'],
      dataScope: 'self',
    });

    statusKey = `client_visit_${suffix}`;
    await request(app.getHttpServer())
      .post('/api/presence/status-types')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ key: statusKey, label: '客户来访', sortOrder: 60 })
      .expect(201);

    const definition = await request(app.getHttpServer())
      .put(`/api/forms/definitions/presence.status.${statusKey}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        revision: 0,
        fields: [
          {
            fieldKey: 'destination',
            label: '目的地',
            fieldType: 'text',
            required: true,
            sortOrder: 1,
          },
          {
            fieldKey: 'note',
            label: '说明',
            fieldType: 'textarea',
            required: false,
            sortOrder: 2,
          },
        ],
      })
      .expect(200);

    await register(d1A.token, {
      status: statusKey,
      remark: '=1+1',
      form: {
        definitionRevision: definition.body.revision,
        values: [
          { fieldKey: 'destination', value: 'SECRET_D1' },
          { fieldKey: 'note', value: '=SUM(1,2)' },
        ],
      },
    });
    await register(d2B.token, {
      status: statusKey,
      remark: 'B remark',
      form: {
        definitionRevision: definition.body.revision,
        values: [
          { fieldKey: 'destination', value: 'SECRET_D2' },
          { fieldKey: 'note', value: 'B note' },
        ],
      },
    });
  });

  afterAll(async () => {
    await app?.close();
    await fs.rm(root, { recursive: true, force: true });
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('exports scoped base rows plus authorized forms columns as a real xlsx', async () => {
    const response = await fetchExport(departmentExportManager.token, {
      columns: BASE_COLUMNS.join(','),
      includeFormFields: 'true',
    });
    const body: Buffer = response.body;
    expect(Buffer.isBuffer(body)).toBe(true);
    expect(body.subarray(0, 2).toString('utf8')).toBe('PK');
    expect(response.headers['content-type']).toBe(XLSX_MIME);
    const disposition = String(response.headers['content-disposition']);
    expect(disposition).toMatch(/filename="presence-board-\d{4}-\d{2}-\d{2}\.xlsx"/);
    expect(disposition).toMatch(/filename\*=UTF-8''[^\s;]+/);
    expect(disposition).toContain(encodeURIComponent('在位看板-'));
    expect(Number(response.headers['content-length'])).toBe(body.length);
    expect(response.headers['cache-control']).toContain('no-store');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-trace-id']).toBeTruthy();

    const entries = unzipSync(new Uint8Array(body));
    for (const required of [
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
      'xl/sharedStrings.xml',
    ]) {
      expect(entries[required], `missing OOXML entry ${required}`).toBeDefined();
    }
    const sheetXml = strFromU8(entries['xl/worksheets/sheet1.xml']);
    expect(/<f\b/.test(sheetXml)).toBe(false);

    const rows = readWorkbookRows(body);
    expect(rows[0].slice(0, 7)).toEqual(BASE_HEADERS);
    expect(rows[0].slice(7)).toEqual(['客户来访 · 目的地', '客户来访 · 说明']);
    const text = rows.flat().join('\n');

    expect(text).toContain(d1A.employeeNo);
    expect(text).toContain(d1A.account);
    expect(text).toContain('客户来访');
    expect(text).toContain('SECRET_D1');
    expect(text).not.toContain(d2B.employeeNo);
    expect(text).not.toContain(d2B.account);
    expect(text).not.toContain('SECRET_D2');

    const rowA = rows.find((row) => row[1] === d1A.employeeNo);
    expect(rowA).toBeDefined();
    expect(rowA?.[3]).toBe('客户来访');
    expect(rowA?.[6]).toBe("'=1+1");
    expect(rowA?.[7]).toBe('SECRET_D1');
    expect(rowA?.[8]).toBe("'=SUM(1,2)");

    const rowC = rows.find((row) => row[1] === d1C.employeeNo);
    expect(rowC).toBeDefined();
    expect(rowC?.[0]).toBe(d1C.account);
    expect(rowC?.[3]).toBe('在岗');
    expect(rowC?.[4]).toBe('');
    expect(rowC?.[5]).toBe('');
    expect(rowC?.[6]).toBe('');
    expect(rowC?.slice(7)).toEqual(Array(rows[0].length - 7).fill(''));
  });

  it('omits forms columns and secret values when includeFormFields is missing or false', async () => {
    for (const query of [
      { columns: BASE_COLUMNS.join(',') },
      { columns: BASE_COLUMNS.join(','), includeFormFields: 'false' },
    ]) {
      const response = await fetchExport(departmentExportManager.token, query);
      const rows = readWorkbookRows(response.body as Buffer);
      expect(rows[0]).toEqual(BASE_HEADERS);
      const text = rows.flat().join('\n');
      expect(text).toContain(d1A.employeeNo);
      expect(text).toContain(d1C.employeeNo);
      expect(text).not.toContain('SECRET_D1');
      expect(text).not.toContain('SECRET_D2');
      expect(text).not.toContain('客户来访 · 目的地');
      expect(text).not.toContain('目的地');
      expect(text).not.toContain('说明');
    }
  });

  it('still exports base rows without forms columns for a board viewer lacking forms:record:view', async () => {
    const response = await fetchExport(boardOnly.token, {
      columns: BASE_COLUMNS.join(','),
      includeFormFields: 'true',
    });
    const rows = readWorkbookRows(response.body as Buffer);
    expect(rows[0]).toEqual(BASE_HEADERS);
    const text = rows.flat().join('\n');
    expect(text).toContain(d1A.employeeNo);
    expect(text).toContain(d1C.employeeNo);
    expect(text).not.toContain('SECRET_D1');
    expect(text).not.toContain('目的地');
    expect(text).not.toContain('说明');
  });

  it('keeps company and self scopes aligned with the board scope', async () => {
    const company = await fetchExport(companyExportManager.token, {
      columns: BASE_COLUMNS.join(','),
      includeFormFields: 'true',
    });
    const companyText = readWorkbookRows(company.body as Buffer).flat().join('\n');
    expect(companyText).toContain(d1A.employeeNo);
    expect(companyText).toContain(d2B.employeeNo);
    expect(companyText).toContain('SECRET_D1');
    expect(companyText).toContain('SECRET_D2');

    const self = await fetchExport(selfExport.token, {
      columns: BASE_COLUMNS.join(','),
      includeFormFields: 'true',
    });
    const selfRows = readWorkbookRows(self.body as Buffer);
    expect(selfRows).toHaveLength(2);
    expect(selfRows[0]).toEqual(BASE_HEADERS);
    expect(selfRows[1][1]).toBe(selfExport.employeeNo);
    expect(selfRows[1][0]).toBe(selfExport.account);
    const selfText = selfRows.flat().join('\n');
    expect(selfText).not.toContain(d1A.employeeNo);
    expect(selfText).not.toContain(d2B.employeeNo);
    expect(selfText).not.toContain('SECRET_D1');
    expect(selfText).not.toContain('SECRET_D2');
  });

  it('keeps formula-like base and form text as escaped string cells with no formula node', async () => {
    const response = await fetchExport(departmentExportManager.token, {
      columns: BASE_COLUMNS.join(','),
      includeFormFields: 'true',
    });
    const body: Buffer = response.body;
    expect(body[0]).toBe(0x50);
    expect(body[1]).toBe(0x4b);
    const entries = unzipSync(new Uint8Array(body));
    const sharedXml = strFromU8(entries['xl/sharedStrings.xml']);
    const sheetXml = strFromU8(entries['xl/worksheets/sheet1.xml']);
    expect(sharedXml).toContain("'=1+1");
    expect(sharedXml).toContain("'=SUM(1,2)");
    expect(/<f\b/.test(sheetXml)).toBe(false);
    expect(sheetXml).not.toContain('SECRET_D1');
    expect(sheetXml).not.toContain('<f>');
  });

  it('returns JSON envelopes, never xlsx headers, for auth and validation failures', async () => {
    const unauthenticated = await request(app.getHttpServer())
      .get('/api/presence/board/export?columns=userName')
      .expect(401);
    expect(unauthenticated.headers['content-type']).toContain('application/json');
    expect(unauthenticated.headers['content-disposition']).toBeUndefined();
    expect(unauthenticated.body).toMatchObject({
      success: false,
      code: 'HTTP_401',
      traceId: expect.any(String),
    });
    expect(JSON.stringify(unauthenticated.body)).not.toContain('SECRET_D1');

    const forbidden = await request(app.getHttpServer())
      .get('/api/presence/board/export?columns=userName')
      .set('Authorization', `Bearer ${noBoard.token}`)
      .expect(403);
    expect(forbidden.headers['content-type']).toContain('application/json');
    expect(forbidden.headers['content-disposition']).toBeUndefined();
    expect(forbidden.body).toMatchObject({
      success: false,
      code: 'HTTP_403',
      traceId: expect.any(String),
    });

    const invalidQueries = [
      { query: { includeFormFields: 'true' }, label: 'missing columns' },
      { query: { columns: 'userName,evil' }, label: 'unknown column' },
      { query: { columns: 'userName,userName' }, label: 'duplicate column' },
      { query: { columns: 'userName', includeFormFields: 'yes' }, label: 'bad boolean' },
      {
        query: {
          columns: 'userName',
          includeFormFields: 'true',
          departmentId: departmentTwo.id,
        },
        label: 'extra row-scope query',
      },
    ];
    for (const { query, label } of invalidQueries) {
      const response = await exportRequest(departmentExportManager.token, query).expect(400);
      expect(response.headers['content-type'], label).toContain('application/json');
      expect(response.headers['content-disposition'], label).toBeUndefined();
      expect(response.headers['content-type'], label).not.toContain(XLSX_MIME);
      expect(response.body, label).toMatchObject({
        success: false,
        code: 'HTTP_400',
        traceId: expect.any(String),
      });
      expect(typeof response.body.message, label).toBe('string');
      expect(response.body.message.length, label).toBeGreaterThan(0);
      expect(JSON.stringify(response.body), label).not.toContain('SECRET_D1');
    }
  });

  it('returns a JSON error envelope with no xlsx headers or success audit when the service fails with 413 or 500', async () => {
    const formsLink = app.get<PresenceFormsLinkPort>(PRESENCE_FORMS_LINK);
    const auditService = app.get<PlatformAuditPort>(PLATFORM_AUDIT_SERVICE);
    const formsSpy = vi.spyOn(formsLink, 'getStatusFormRecords');
    const auditSpy = vi.spyOn(auditService, 'record');

    try {
      formsSpy.mockRejectedValueOnce(
        new PayloadTooLargeException('导出数据超过 67108864 字节上限'),
      );
      const tooLarge = await exportRequest(departmentExportManager.token, {
        columns: BASE_COLUMNS.join(','),
        includeFormFields: 'true',
      }).expect(413);
      expect(tooLarge.headers['content-type']).toContain('application/json');
      expect(tooLarge.headers['content-type']).not.toContain(XLSX_MIME);
      expect(tooLarge.headers['content-disposition']).toBeUndefined();
      expect(Buffer.isBuffer(tooLarge.body)).toBe(false);
      expect(tooLarge.body).toMatchObject({
        success: false,
        code: 'HTTP_413',
        traceId: expect.any(String),
      });
      expect(JSON.stringify(tooLarge.body)).not.toContain('SECRET_D1');
      expect(auditSpy).not.toHaveBeenCalled();

      formsSpy.mockRejectedValueOnce(new Error('forced forms storage failure'));
      const failed = await exportRequest(departmentExportManager.token, {
        columns: BASE_COLUMNS.join(','),
        includeFormFields: 'true',
      }).expect(500);
      expect(failed.headers['content-type']).toContain('application/json');
      expect(failed.headers['content-type']).not.toContain(XLSX_MIME);
      expect(failed.headers['content-disposition']).toBeUndefined();
      expect(failed.body).toMatchObject({
        success: false,
        code: 'COMMON_INTERNAL_ERROR',
        traceId: expect.any(String),
      });
      expect(JSON.stringify(failed.body)).not.toContain('SECRET_D1');
      expect(auditSpy).not.toHaveBeenCalled();
    } finally {
      formsSpy.mockRestore();
      auditSpy.mockRestore();
    }
  });

  async function createDepartment(code: string, name: string) {
    const response = await request(app.getHttpServer())
      .post('/api/platform/departments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code, name })
      .expect(201);
    return response.body as { id: string; name: string };
  }

  async function createUser(input: {
    account: string;
    departmentId: string;
    permissions: string[];
    dataScope: 'self' | 'department' | 'department_tree' | 'company';
  }): Promise<TestUser> {
    const employeeNo = input.account.slice(0, 20);
    const employee = await request(app.getHttpServer())
      .post('/api/platform/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        departmentId: input.departmentId,
        employeeNo,
        account: input.account,
        name: input.account,
        initialPassword: testUserPassword,
      })
      .expect(201);
    if (input.permissions.length > 0) {
      const role = await request(app.getHttpServer())
        .post('/api/platform/roles')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          enterpriseId: 'ent-default',
          code: `${input.account}-role`,
          name: `${input.account} role`,
          permissionCodes: input.permissions,
          dataScopes: [{ dataType: 'presence', scope: input.dataScope }],
        })
        .expect(201);
      await request(app.getHttpServer())
        .put(`/api/platform/employees/${employee.body.id}/roles`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ roleIds: [role.body.id] })
        .expect(200);
    }
    return {
      id: employee.body.id as string,
      account: input.account,
      employeeNo,
      token: await login(input.account, testUserPassword),
    };
  }

  async function register(
    token: string,
    input: { status: string; remark: string; form: unknown },
  ): Promise<void> {
    const now = Date.now();
    await request(app.getHttpServer())
      .post('/api/presence/status-records')
      .set('Authorization', `Bearer ${token}`)
      .send({
        status: input.status,
        startAt: new Date(now - 60_000).toISOString(),
        endAt: new Date(now + 3_600_000).toISOString(),
        remark: input.remark,
        form: input.form,
      })
      .expect(201);
  }

  function exportRequest(token: string, query: Record<string, string | undefined>) {
    return request(app.getHttpServer())
      .get('/api/presence/board/export')
      .set('Authorization', `Bearer ${token}`)
      .query(query);
  }

  async function fetchExport(token: string, query: Record<string, string | undefined>) {
    return exportRequest(token, query).buffer(true).parse(binaryParser).expect(200);
  }

  async function login(account: string, password: string): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/api/platform/auth/login')
      .send({ account, password })
      .expect(201);
    return response.body.accessToken;
  }
});

function binaryParser(
  response: request.Response,
  callback: (error: Error | null, body: Buffer) => void,
): void {
  const chunks: Buffer[] = [];
  response.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
  response.on('error', (error: Error) => callback(error, Buffer.alloc(0)));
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
