import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

// Replace the joke skip link text on saved drafts. Edited values are left alone.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`UPDATE \`sites\` SET \`page_skip_label\` = 'Skip to main content' WHERE \`page_skip_label\` = 'Skip to the dangerous part';`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`UPDATE \`sites\` SET \`page_skip_label\` = 'Skip to the dangerous part' WHERE \`page_skip_label\` = 'Skip to main content';`)
}
