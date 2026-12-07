import { env } from '$env/dynamic/private';
import fs from 'node:fs';
import path from 'node:path';

export function databasePath(): string {
	return env.DATABASE_PATH ?? path.resolve(process.cwd(), 'data/wedding.db');
}

export function uploadDir(): string {
	return env.UPLOAD_DIR ?? path.resolve(process.cwd(), 'uploads');
}

export function backupsDir(): string {
	return env.BACKUP_DIR ?? path.resolve(process.cwd(), 'backups');
}

export function isProduction(): boolean {
	return env.NODE_ENV === 'production' || process.env.NODE_ENV === 'production';
}

/** APP_ORIGIN is required in production so cookies + origin checks use the real host. */
export function appOrigin(): string | null {
	return env.APP_ORIGIN ?? null;
}

export function ensureDir(dir: string): void {
	fs.mkdirSync(dir, { recursive: true });
}
