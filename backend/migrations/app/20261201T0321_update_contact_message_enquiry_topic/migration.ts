#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/4269d0ebb2518352965a28ce995c460d9dc55791eb89531306cfaf3455f9a140/contract';
import endContract from '../../snapshots/4269d0ebb2518352965a28ce995c460d9dc55791eb89531306cfaf3455f9a140/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e39db9dc1d7fc04f01d8b223d01d2795d9a9f24b9b0442aa76c54645c44c8b42/contract';
import startContract from '../../snapshots/e39db9dc1d7fc04f01d8b223d01d2795d9a9f24b9b0442aa76c54645c44c8b42/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'EnquiryTopic',
        members: ['GENERAL', 'OJT', 'CORPORATE', 'PROGRAM', 'CONSULTING', 'SUPPORT'],
      }),
      this.addColumn({
        schema: 'public',
        table: 'ContactMessage',
        column: col('program', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'ContactMessage',
        column: col('topic', '"EnquiryTopic"', {
          notNull: true,
          default: lit('GENERAL'),
          codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'EnquiryTopic' } },
        }),
      }),
      this.createIndex({
        schema: 'public',
        table: 'ContactMessage',
        index: 'ContactMessage_status_createdAt_idx',
        columns: ['status', 'createdAt'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
