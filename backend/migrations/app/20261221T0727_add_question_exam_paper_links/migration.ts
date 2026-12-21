#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/1afec1a6816d2ce1954be9d5eff0164850a316b4e052c47258b642ab73d6f38e/contract';
import startContract from '../../snapshots/1afec1a6816d2ce1954be9d5eff0164850a316b4e052c47258b642ab73d6f38e/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/e1f478dcfa8524a76b3a6b67899c3959986c3f8373ddbc2a9f2b902a32f186bd/contract';
import endContract from '../../snapshots/e1f478dcfa8524a76b3a6b67899c3959986c3f8373ddbc2a9f2b902a32f186bd/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'QuestionExam',
        columns: [
          col('examId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('questionId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['questionId', 'examId'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'QuestionPaper',
        columns: [
          col('paperId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('questionId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['questionId', 'paperId'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'QuestionExam',
        index: 'QuestionExam_examId_idx',
        columns: ['examId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'QuestionPaper',
        index: 'QuestionPaper_paperId_idx',
        columns: ['paperId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'QuestionExam',
        foreignKey: {
          name: 'QuestionExam_questionId_fkey',
          columns: ['questionId'],
          references: { schema: 'public', table: 'Question', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'QuestionExam',
        foreignKey: {
          name: 'QuestionExam_examId_fkey',
          columns: ['examId'],
          references: { schema: 'public', table: 'Exam', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'QuestionPaper',
        foreignKey: {
          name: 'QuestionPaper_questionId_fkey',
          columns: ['questionId'],
          references: { schema: 'public', table: 'Question', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'QuestionPaper',
        foreignKey: {
          name: 'QuestionPaper_paperId_fkey',
          columns: ['paperId'],
          references: { schema: 'public', table: 'Paper', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
