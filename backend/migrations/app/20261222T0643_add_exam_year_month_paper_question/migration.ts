#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/b5f8872631e46f4344d9a2ef1f4fdf2da2229891757db72514e37ddea0835605/contract';
import endContract from '../../snapshots/b5f8872631e46f4344d9a2ef1f4fdf2da2229891757db72514e37ddea0835605/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e1f478dcfa8524a76b3a6b67899c3959986c3f8373ddbc2a9f2b902a32f186bd/contract';
import startContract from '../../snapshots/e1f478dcfa8524a76b3a6b67899c3959986c3f8373ddbc2a9f2b902a32f186bd/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'ExamYearMonthPaperQuestion',
        columns: [
          col('examId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('month', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('paperId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('questionId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('year', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['questionId', 'examId', 'year', 'month'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'Question',
        column: col('askedMonth', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Question',
        column: col('askedYear', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Question',
        column: col('sourceCode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.createIndex({
        schema: 'public',
        table: 'ExamYearMonthPaperQuestion',
        index: 'ExamYearMonthPaperQuestion_examId_year_month_idx',
        columns: ['examId', 'year', 'month'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ExamYearMonthPaperQuestion',
        index: 'ExamYearMonthPaperQuestion_paperId_year_idx',
        columns: ['paperId', 'year'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Question',
        index: 'Question_askedYear_idx',
        columns: ['askedYear'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ExamYearMonthPaperQuestion',
        foreignKey: {
          name: 'ExamYearMonthPaperQuestion_questionId_fkey',
          columns: ['questionId'],
          references: { schema: 'public', table: 'Question', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ExamYearMonthPaperQuestion',
        foreignKey: {
          name: 'ExamYearMonthPaperQuestion_examId_fkey',
          columns: ['examId'],
          references: { schema: 'public', table: 'Exam', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ExamYearMonthPaperQuestion',
        foreignKey: {
          name: 'ExamYearMonthPaperQuestion_paperId_fkey',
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
