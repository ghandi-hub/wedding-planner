import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
const dir = process.env.BACKUP_DIR;
const file = path.join(
	dir,
	fs.readdirSync(dir).find((f) => f.endsWith('.db'))
);
const db = new Database(file, { readonly: true });
console.log('file', path.basename(file));
console.log('integrity', db.pragma('integrity_check', { simple: true }));
console.log('fk_violations', db.pragma('foreign_key_check').length);
console.log('users', db.prepare('select count(*) n from users').get().n);
console.log('members', db.prepare('select count(*) n from wedding_members').get().n);
console.log(
	'payments_table',
	db.prepare("select count(*) n from sqlite_master where name='payments'").get().n
);
db.close();
