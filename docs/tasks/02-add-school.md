# ТЗ 02: скрипт «школа + директор»

Проект: `/home/maksym/MyProjects/Home Folder/liceum-mastery`. Все пути ниже указаны от его корня.
Перед работой прочитай `AGENTS.md` и раздел `## Tenancy` в `PRODUCT.md`.

Цель: супер-админ (разработчик) одной командой создаёт школу со стандартными предметами и её директора. Пароль директора скрипт генерирует сам и выводит один раз. Учителей, классы и учеников директор потом заводит через интерфейс.

## Запреты (нарушать нельзя)

- Не делай `git commit` и `git push`.
- **Продакшен не трогай вообще:** не запускай ничего с `.env.production.local`, включая `db:add-school:prod`. Всё тестируй на dev-базе (`.env`).
- Не выводи значения `DATABASE_URL` и содержимое файлов `.env*`.
- Не меняй ничего, кроме перечисленного. Без рефакторинга и «улучшений по пути».

## Шаг 1. Общий список предметов

1. Создай `src/db/subjects.ts`:
   ```ts
   /** Subjects every new school starts with (PRODUCT.md › Tests); admins add more on the school page. */
   export const STANDARD_SUBJECTS = [
     "Українська мова",
     "Українська література",
     "Зарубіжна література",
     "Англійська мова",
     "Алгебра",
     "Геометрія",
     "Математика",
     "Історія України",
     "Всесвітня історія",
     "Географія",
     "Біологія",
     "Хімія",
     "Фізика",
     "Інформатика",
   ];
   ```
2. В `src/db/seed.ts`:
   - удали весь блок `const SUBJECTS = [ … ];`;
   - после строки `import { hashSecret } from "../lib/secret.ts";` добавь `import { STANDARD_SUBJECTS } from "./subjects.ts";`;
   - в функции `createSchool` замени `SUBJECTS.map` на `STANDARD_SUBJECTS.map`.
3. Проверка: `grep -n "SUBJECTS" src/db/seed.ts` находит только импорт и `STANDARD_SUBJECTS.map`.

## Шаг 2. Скрипт

Создай `src/db/add-school.ts` ровно с этим содержимым:

```ts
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
```

## Шаг 3. Команды в `package.json`

После строки `"db:seed": …` добавь:

```json
"db:add-school": "node --env-file=.env src/db/add-school.ts",
"db:add-school:prod": "node --env-file=.env.production.local src/db/add-school.ts",
```

## Шаг 4. Проверка на dev-базе

Для SQL используй эту команду, подставляя запрос последним аргументом:

```sh
node --env-file=.env --input-type=module -e "import {neon} from '@neondatabase/serverless'; const sql = neon(process.env.DATABASE_URL); console.log(await sql.query(process.argv[1]))" "<SQL>"
```

Выполни по порядку и запиши результат каждого шага (exit code и вывод):

- a. `pnpm db:add-school` без аргументов → строка `Usage: …`, exit 1.
- b. `pnpm db:add-school "Тестовий ліцей" "Test-Director@Example.com" "Тестенко Тест Тестович"` → exit 0. В выводе `School #… «Тестовий ліцей» created with 14 subjects.`, email в нижнем регистре, `Password: …` из 12 символов. Запомни пароль для шага d.
- c. SQL: `select s.name, (select count(*) from subjects where school_id = s.id)::int as subjects, u.email, u.rank, u.title from schools s join users u on u.school_id = s.id where s.name = 'Тестовий ліцей'` → одна строка: `subjects: 14`, `email: test-director@example.com`, `rank: director`, `title: Директор`.
- d. Проверка пароля, подставь пароль из шага b последним аргументом:
  ```sh
  node --env-file=.env --input-type=module -e "
  import {neon} from '@neondatabase/serverless';
  import {verifySecret} from './src/lib/secret.ts';
  const sql = neon(process.env.DATABASE_URL);
  const [u] = await sql.query(\"select password_hash from users where email = 'test-director@example.com'\");
  console.log('password ok:', await verifySecret(process.argv[1], u.password_hash));
  " "<пароль из шага b>"
  ```
  → `password ok: true`.
- e. Повтори команду из шага b → `Refusing: test-director@example.com already has an account.`, exit 1.
- f. `pnpm db:add-school "Тестовий ліцей" other-director@example.com "Інший Директор"` → `Refusing: a school named «Тестовий ліцей» already exists.`, exit 1.
- g. SQL: `select count(*)::int as n from schools where name = 'Тестовий ліцей'` → `n: 1`.
- h. Уборка. Три SQL-команды по очереди:
  1. `delete from users where email = 'test-director@example.com'`
  2. `delete from subjects where school_id in (select id from schools where name = 'Тестовий ліцей')`
  3. `delete from schools where name = 'Тестовий ліцей'`
- i. `pnpm db:seed` → exit 0. Это доказывает, что сид работает с вынесенным списком предметов и что после уборки не осталось реальных пользователей: иначе защита сида его остановит.

## Шаг 5. Документация

1. `PRODUCT.md`, раздел `## Tenancy`: пункт, начинающийся с `- **The super-admin (the developer) creates schools and their directors by script.**`, целиком замени на:
   ```
   - **The super-admin (the developer) creates schools and their directors by script**: `pnpm db:add-school:prod "<school>" <email> "<full name>"` adds the school with the standard subjects and its director, and prints the director's generated password once. There is no public sign-up and no super-admin UI.
   ```
2. `AGENTS.md`, раздел `## Setup`: в конец пункта, который начинается с `- Production:`, допиши предложение:
   ```
   `pnpm db:add-school:prod "<school>" <email> "<full name>"` adds a school and its director.
   ```

## Шаг 6. Проверки

По очереди, записывая результат каждой:
`pnpm fmt` → `pnpm typecheck` → `pnpm lint` → `pnpm exec oxlint src/db` → `pnpm check` → `pnpm build`.

Полный `pnpm lint:oxlint` и до этой работы падал на двух старых ошибках в `materials-filter.tsx` и `test-screen.tsx`, их не трогай. В `src/db` ошибок быть не должно. Если что-то падает из-за твоих правок, исправь. Если падает по причине, не связанной с ними, ничего не трогай и опиши это в отчёте.

## Отчёт (на русском)

1. Изменённые и новые файлы (`git status --short`).
2. Результаты шагов 4 a–i. Тестовый пароль из шага b не выводи, достаточно написать, что он из 12 символов.
3. Результат каждой проверки шага 6.
4. Что не сделано или сделано не так, как написано в ТЗ, и почему.
