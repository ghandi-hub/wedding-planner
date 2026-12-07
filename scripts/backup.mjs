#!/usr/bin/env node
/**
 * Safe SQLite backup. Uses VACUUM INTO against the live database instead of copying the
 * main file, because a WAL database's .db file alone can be missing committed data.
 * Never opens the database read-write and never touches -wal/-shm files.
 *
 * Usage: node scripts/backup.mjs [--keep N] [--label text]
 * Env: DATABASE_PATH, BACKUP_DIR, BACKUP_RETENTION_DAYS
 */
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const argValue = (name) => {
	const i = process.argv.indexOf(`--${name}`);
	return i === -1 ? null : (process.argv[i + 1] ?? null);
};

const dbPath = path.resolve(process.env.DATABASE_PATH ?? 'data/wedding.db');
const backupDir = path.resolve(process.env.BACKUP_DIR ?? 'backups');
const keepDays = Number(argValue('keep') ?? process.env.BACKUP_RETENTION_DAYS ?? 14);
const label = (argValue('label') ?? '').replace(/[^a-z0-9_-]/gi, '');

if (!fs.existsSync(dbPath)) {
	console.error(`Database not found: ${dbPath}`);
	process.exit(1);
}
if (!Number.isFinite(keepDays) || keepDays < 1) {
	console.error('Retention must be a positive number of days.');
	process.exit(1);
}

fs.mkdirSync(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const target = path.join(backupDir, `wedding-${stamp}${label ? `-${label}` : ''}.db`);
if (fs.existsSync(target)) {
	console.error(`Refusing to overwrite existing backup: ${target}`);
	process.exit(1);
}

const sqlite = new Database(dbPath, { readonly: true, fileMustExist: true });
try {
	sqlite.pragma('busy_timeout = 5000');
	// Parameterised VACUUM INTO is not allowed; the path is built above, never user-supplied.
	sqlite.prepare('VACUUM INTO ?').run(target);
	const check = new Database(target, { readonly: true, fileMustExist: true });
	try {
		const integrity = check.pragma('integrity_check', { simple: true });
		if (integrity !== 'ok') throw new Error(`Backup integrity check failed: ${integrity}`);
		const tables = check
			.prepare("select count(*) as n from sqlite_master where type = 'table'")
			.get().n;
		if (tables < 10) throw new Error(`Backup has too few tables: ${tables}`);
	} finally {
		check.close();
	}
} finally {
	sqlite.close();
}

const cutoff = Date.now() - keepDays * 24 * 60 * 60 * 1000;
let pruned = 0;
for (const name of fs.readdirSync(backupDir)) {
	if (!name.startsWith('wedding-') || !name.endsWith('.db')) continue;
	const file = path.join(backupDir, name);
	if (fs.statSync(file).mtimeMs < cutoff) {
		fs.rmSync(file);
		pruned += 1;
	}
}

const size = fs.statSync(target).size;
console.log(`Backup created: ${target} (${(size / 1024 / 1024).toFixed(2)} MiB)`);
console.log(`Pruned ${pruned} backup(s) older than ${keepDays} day(s).`);
