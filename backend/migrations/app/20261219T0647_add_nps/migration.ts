#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/1afec1a6816d2ce1954be9d5eff0164850a316b4e052c47258b642ab73d6f38e/contract';
import endContract from '../../snapshots/1afec1a6816d2ce1954be9d5eff0164850a316b4e052c47258b642ab73d6f38e/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/8c1e77c8e3e7555e40ed4059a7703d32ba034ff60fb6d1183eeda7d43b157ab5/contract';
import startContract from '../../snapshots/8c1e77c8e3e7555e40ed4059a7703d32ba034ff60fb6d1183eeda7d43b157ab5/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addNativeEnumValue({ schema: 'public', typeName: 'TokenType', value: 'LOGIN_OTP' }),
      this.createTable({
        schema: 'public',
        table: 'NpsResponse',
        columns: [
          col('attemptId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('comment', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('score', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('testId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'NpsResponse',
        index: 'NpsResponse_attemptId_key',
        columns: ['attemptId'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'NpsResponse',
        index: 'NpsResponse_createdAt_idx',
        columns: ['createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'NpsResponse',
        index: 'NpsResponse_testId_idx',
        columns: ['testId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'NpsResponse',
        foreignKey: {
          name: 'NpsResponse_attemptId_fkey',
          columns: ['attemptId'],
          references: { schema: 'public', table: 'Attempt', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'NpsResponse',
        foreignKey: {
          name: 'NpsResponse_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
