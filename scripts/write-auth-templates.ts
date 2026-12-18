/**
 * Writes supabase/email-templates/*.html from lib/email-templates.ts, so the files pasted into the
 * Supabase dashboard always match the app's email layout. Run: npx tsx scripts/write-auth-templates.ts
 * (tests/phase-6.test.ts fails if the files are out of date).
 */
import { writeFileSync } from "node:fs";
import { AUTH_TEMPLATES, buildAuthTemplate, type AuthTemplate } from "../lib/email-templates";

for (const kind of Object.keys(AUTH_TEMPLATES) as AuthTemplate[]) {
  writeFileSync(`supabase/email-templates/${kind}.html`, buildAuthTemplate(kind) + "\n");
  console.log(`supabase/email-templates/${kind}.html  ->  Supabase: Auth > Email Templates > ${AUTH_TEMPLATES[kind].dashboard}`);
}
