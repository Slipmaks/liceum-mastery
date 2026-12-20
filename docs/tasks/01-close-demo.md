# ТЗ 01: закрыть демо

Проект: `/home/maksym/MyProjects/Home Folder/liceum-mastery`. Все пути ниже указаны от его корня.
Перед работой прочитай `AGENTS.md` и разделы `PRODUCT.md`, которые затрагиваешь.

Цель: платформа переходит из демо в пилот с реальной школой. С главной убираем демо-вход, сид не должен иметь возможности стереть реальные данные, нужна команда миграции продакшен-базы и отчёт о состоянии продакшен-базы.

## Запреты (нарушать нельзя)

- Не делай `git commit` и `git push`.
- **В продакшен-базу ничего не пиши.** С файлом `.env.production.local` разрешена только одна команда — SELECT из шага 4. Не запускай `pnpm db:migrate:prod`. Не запускай `db:seed` и `db:migrate` с продакшен-переменными.
- Не выводи значения `DATABASE_URL` и содержимое файлов `.env*`.
- Не меняй ничего, кроме перечисленного. Без рефакторинга и «улучшений по пути».

## Шаг 1. Убрать демо-вход

1. Удали файл `src/app/quick-login.tsx`.
2. `src/app/page.tsx`: удали `import { QuickLogin } from "./quick-login";` и строку `<QuickLogin />`.
3. `src/app/auth-actions.ts`: удали комментарий `// Demo only: …`, константу `DEMO_STAFF` и функцию `quickLogin` целиком. Затем удали из импортов этого файла только те имена, которые больше нигде в файле не используются. Каждое имя проверь поиском по файлу.
4. Проверка: `grep -rn "quickLogin\|QuickLogin\|quick-login\|DEMO_STAFF" src` ничего не находит.

## Шаг 2. Защита сида

В `src/db/seed.ts`:

1. Первую строку замени на:
   ```ts
   // Resets the dev database to the data in PRODUCT.md › Dev data. WIPES EVERY TABLE first; refuses if any user is not a `.demo` account.
   ```
2. Перед строкой `await db.execute(sql\`truncate schools restart identity cascade\`);` вставь:
   ```ts
   // Never wipe a database with real accounts: only `.demo` users may be lost.
   const [real] = await db
     .select({ id: t.users.id })
     .from(t.users)
     .where(sql`${t.users.email} not like '%.demo'`)
     .limit(1);
   if (real) {
     console.error("Refusing to seed: this database has non-demo users.");
     process.exit(1);
   }
   ```
3. Проверка на **dev**-базе (файл `.env`; разрешено, это dev). Для SQL используй эту команду, подставляя запрос последним аргументом:
   ```sh
   node --env-file=.env --input-type=module -e "import {neon} from '@neondatabase/serverless'; const sql = neon(process.env.DATABASE_URL); console.log(await sql.query(process.argv[1]))" "<SQL>"
   ```
   Выполни по порядку и запиши результат каждого шага:
   - a. `pnpm db:seed` → должен пройти успешно (exit 0).
   - b. SQL: `insert into users (school_id, email, name, password_hash, rank) values ((select min(id) from schools), 'guard-check@example.com', 'Guard', 'x', 'teacher')`
   - c. `pnpm db:seed` → должен **упасть** с текстом `Refusing to seed` и exit 1.
   - d. SQL: `delete from users where email = 'guard-check@example.com'`
   - e. `pnpm db:seed` → снова проходит успешно.

## Шаг 3. Команда миграции продакшен-базы

В `package.json` после строки `"db:migrate": "drizzle-kit migrate",` добавь:

```json
"db:migrate:prod": "node --env-file=.env.production.local node_modules/drizzle-kit/bin.cjs migrate",
```

Не запускай её. `--env-file` перекрывает `.env`, это уже проверено.

## Шаг 4. Отчёт о продакшен-базе (только чтение)

Выполни **ровно одну** команду и больше ничего не запускай с `.env.production.local`:

```sh
node --env-file=.env.production.local --input-type=module -e "
import {neon} from '@neondatabase/serverless';
const sql = neon(process.env.DATABASE_URL);
const tables = await sql.query(\"select table_schema, table_name from information_schema.tables where table_schema in ('public','drizzle') order by 1,2\");
console.log('tables:', tables.map(r => r.table_schema + '.' + r.table_name).join(', ') || 'none');
const has = n => tables.some(r => r.table_name === n);
if (has('__drizzle_migrations')) console.log('migrations applied:', (await sql.query('select count(*)::int as n from drizzle.__drizzle_migrations'))[0].n);
if (has('users')) console.log('counts:', (await sql.query(\"select (select count(*) from schools)::int as schools, (select count(*) from users)::int as users, (select count(*) from users where email like '%.demo')::int as demo_users, (select count(*) from students)::int as students\"))[0]);
"
```

Для сравнения: в репозитории `ls drizzle/*.sql | wc -l` миграций.

## Шаг 5. Документация

1. `PRODUCT.md`, строка `Status: **demo**. …` целиком заменяется на:
   ```
   Status: **pilot**. One real school runs on production, still on free tiers only. The dev database holds the seed data (see [Dev data](#dev-data)).
   ```
2. `PRODUCT.md`, раздел `## Demo data` (заголовок и оба пункта под ним) заменяется на:
   ```
   ## Dev data

   `pnpm db:seed` wipes the database and fills it with the data below. It is for the dev database only: it refuses to run when any user's email does not end in `.demo`, so it cannot wipe real accounts. Production gets no seed; real schools are added by the super-admin.

   - **Ліцей 1** (playground): a director, a deputy, 2 teachers (one is the homeroom teacher of 9-А), 2 classes of 8–10 students, and 3 tests covering all 4 question types. One test already has results, to show the report, and another is open to 9-А right now. Every seeded user has the password `demo1234`, every seeded student the PIN `1234`.
   - **Ліцей 2**: a director and one teacher. It exists to show that schools cannot see each other.
   ```
3. `AGENTS.md`:
   - фразу `It is a demo on free tiers.` замени на `It is in a pilot with one real school, on free tiers.`
   - в разделе `## Setup` после пункта про `pnpm db:generate` / `pnpm db:migrate` добавь пункт:
     ```
     - Production: put its connection string in `.env.production.local` (gitignored). `pnpm db:migrate:prod` applies migrations there. Never run `pnpm db:seed` against production; it refuses anyway once real users exist.
     ```
4. Проверка: `grep -rn "Demo data\|demo-data" PRODUCT.md AGENTS.md src` ничего не находит.

## Шаг 6. Проверки

По очереди, записывая результат каждой:
`pnpm fmt` → `pnpm typecheck` → `pnpm lint` → `pnpm lint:oxlint` → `pnpm check` → `pnpm build`.
Если что-то падает из-за твоих правок, исправь. Если падает по причине, не связанной с ними, ничего не трогай и опиши это в отчёте.

## Отчёт (на русском)

1. Изменённые и удалённые файлы (`git status --short`).
2. Результаты шагов 2.3 a–e.
3. Вывод шага 4 как есть: в нём только счётчики и имена таблиц.
4. Результат каждой проверки шага 6.
5. Что не сделано или сделано не так, как написано в ТЗ, и почему.
