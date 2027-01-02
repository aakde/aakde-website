#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/9e23d555aaa8d286920ce634e9faf04df952437b97832a86c5d7e5fecdadd53c/contract';
import endContract from '../../snapshots/9e23d555aaa8d286920ce634e9faf04df952437b97832a86c5d7e5fecdadd53c/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/af00d89a564065695238407dadd1e7dc9ee09c102896f2506a8030f2b7de4a7c/contract';
import startContract from '../../snapshots/af00d89a564065695238407dadd1e7dc9ee09c102896f2506a8030f2b7de4a7c/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'JobApplication',
        columns: [
          col('createdAt', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('jobId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'JobApplication',
        index: 'JobApplication_jobId_userId_key',
        columns: ['jobId', 'userId'],
        extras: { unique: true },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
