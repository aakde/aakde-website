#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/205651788e33975fd80650aabcaa9e90356342dd25d885eded93395b190c49ea/contract';
import endContract from '../../snapshots/205651788e33975fd80650aabcaa9e90356342dd25d885eded93395b190c49ea/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/4269d0ebb2518352965a28ce995c460d9dc55791eb89531306cfaf3455f9a140/contract';
import startContract from '../../snapshots/4269d0ebb2518352965a28ce995c460d9dc55791eb89531306cfaf3455f9a140/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Test',
        column: col('blueprint', 'jsonb', { codecRef: { codecId: 'pg/jsonb@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
