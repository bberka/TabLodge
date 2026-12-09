import {DatabaseSync, type StatementSync} from 'node:sqlite';
import type {Sql, SqlValue} from './sql-change-log';

export function sqlite(path: string): Sql & {close(): void} {
	const database = new DatabaseSync(path);
	database.exec('PRAGMA auto_vacuum = INCREMENTAL');
	database.exec('PRAGMA journal_mode = WAL');
	database.exec('PRAGMA synchronous = NORMAL');
	database.exec('PRAGMA journal_size_limit = 4194304');
	database.exec('PRAGMA cache_size = -4000');
	database.exec('PRAGMA temp_store = MEMORY');
	const statements = new Map<string, StatementSync>();
	const prepared = (query: string) => {
		let statement = statements.get(query);
		if (!statement) {
			statement = database.prepare(query);
			statements.set(query, statement);
		}

		return statement;
	};

	return {
		all: (query, ...parameters: SqlValue[]) =>
			prepared(query).all(...parameters) as Array<Record<string, SqlValue>>,
		transaction(work) {
			database.exec('BEGIN IMMEDIATE');
			try {
				const result = work();
				database.exec('COMMIT');
				return result;
			} catch (error) {
				database.exec('ROLLBACK');
				throw error;
			}
		},
		compact() {
			database.exec('PRAGMA incremental_vacuum');
			database.exec('PRAGMA wal_checkpoint(TRUNCATE)');
		},
		close() {
			database.close();
		},
	};
}
