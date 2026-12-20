// Creates a school, its standard subjects and its director (PRODUCT.md › Tenancy). Prints the director's password once.
// Run: pnpm db:add-school:prod "<school name>" <director email> "<director full name>" ["<title>"]
import { randomInt } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "./index.ts";
import { hashSecret } from "../lib/secret.ts";
import { STANDARD_SUBJECTS } from "./subjects.ts";

const [school = "", rawEmail = "", name = "", title = "Директор"] = process.argv
  .slice(2)
  .map((s) => s.trim());
const email = rawEmail.toLowerCase();
if (!school || !name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error(
    'Usage: pnpm db:add-school[:prod] "<school name>" <director email> "<director full name>" ["<title>"]',
  );
  process.exit(1);
}

// No look-alikes (0/o, 1/l/i), so the password can be read out over the phone.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const password = Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

const taken = await db.execute<{ emails: number; schools: number }>(sql`
  select (select count(*) from users where email = ${email})::int as emails,
         (select count(*) from schools where lower(name) = lower(${school}))::int as schools`);
if (taken.rows[0].emails) {
  console.error(`Refusing: ${email} already has an account.`);
  process.exit(1);
}
// The script is not idempotent: a second run would make a twin school.
if (taken.rows[0].schools) {
  console.error(`Refusing: a school named «${school}» already exists.`);
  process.exit(1);
}

// One statement, so a failure leaves no school without its subjects and director.
const res = await db.execute<{ id: number }>(sql`
  with s as (insert into schools (name) values (${school}) returning id),
  subj as (insert into subjects (school_id, name)
    select s.id, x from s, jsonb_array_elements_text(${JSON.stringify(STANDARD_SUBJECTS)}::jsonb) as x),
  u as (insert into users (school_id, email, name, password_hash, rank, title)
    select s.id, ${email}, ${name}, ${await hashSecret(password)}, 'director', ${title} from s)
  select id from s`);

console.log(`School #${res.rows[0].id} «${school}» created with ${STANDARD_SUBJECTS.length} subjects.
Director: ${name} <${email}>
Password: ${password}
Save the password now: only its hash is stored.`);
