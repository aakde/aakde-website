#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/205651788e33975fd80650aabcaa9e90356342dd25d885eded93395b190c49ea/contract';
import startContract from '../../snapshots/205651788e33975fd80650aabcaa9e90356342dd25d885eded93395b190c49ea/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/8c1e77c8e3e7555e40ed4059a7703d32ba034ff60fb6d1183eeda7d43b157ab5/contract';
import endContract from '../../snapshots/8c1e77c8e3e7555e40ed4059a7703d32ba034ff60fb6d1183eeda7d43b157ab5/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Paper',
        columns: [
          col('examId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('slug', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('sortOrder', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'Question',
        column: col('examId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Question',
        column: col('paperId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Test',
        column: col('paperId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.createIndex({
        schema: 'public',
        table: 'Paper',
        index: 'Paper_examId_idx',
        columns: ['examId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Paper',
        index: 'Paper_examId_slug_key',
        columns: ['examId', 'slug'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Question',
        index: 'Question_examId_paperId_status_idx',
        columns: ['examId', 'paperId', 'status'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Paper',
        foreignKey: {
          name: 'Paper_examId_fkey',
          columns: ['examId'],
          references: { schema: 'public', table: 'Exam', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Question',
        foreignKey: {
          name: 'Question_examId_fkey',
          columns: ['examId'],
          references: { schema: 'public', table: 'Exam', columns: ['id'] },
          onDelete: 'setNull',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Question',
        foreignKey: {
          name: 'Question_paperId_fkey',
          columns: ['paperId'],
          references: { schema: 'public', table: 'Paper', columns: ['id'] },
          onDelete: 'setNull',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Test',
        foreignKey: {
          name: 'Test_paperId_fkey',
          columns: ['paperId'],
          references: { schema: 'public', table: 'Paper', columns: ['id'] },
          onDelete: 'setNull',
          onUpdate: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
