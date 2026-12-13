import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

// Adds the header logo upload and the "show brand name next to logo" switch.
// Written as column additions rather than the generated table rebuild, which
// copied the new columns before they existed.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`sites\` ADD \`header_logo_id\` integer REFERENCES media(id) ON DELETE set null;`)
  await db.run(sql`ALTER TABLE \`sites\` ADD \`header_show_name_with_logo\` integer DEFAULT false;`)
  await db.run(sql`CREATE INDEX \`sites_header_header_logo_idx\` ON \`sites\` (\`header_logo_id\`);`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP INDEX \`sites_header_header_logo_idx\`;`)
  await db.run(sql`ALTER TABLE \`sites\` DROP COLUMN \`header_show_name_with_logo\`;`)
  await db.run(sql`ALTER TABLE \`sites\` DROP COLUMN \`header_logo_id\`;`)
}
