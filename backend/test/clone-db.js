// node test/clone-db.js <superuser url> <template db> <new db>
// Creates <new db> as a copy of <template db> (CREATE DATABASE … TEMPLATE). A separate process, so the per-file
// setup (which must be synchronous: it runs before the app's modules load) can wait for it.
const { Client } = require('pg');

(async () => {
  const [superUrl, template, name] = process.argv.slice(2);
  const u = new URL(superUrl.replace('postgresql://', 'http://'));
  const c = new Client({
    host: u.searchParams.get('host') ?? u.hostname,
    port: Number(u.port || 5432),
    user: decodeURIComponent(u.username) || 'postgres',
    password: decodeURIComponent(u.password) || undefined,
    database: 'postgres',
  });
  await c.connect();
  await c.query(`CREATE DATABASE "${name}" TEMPLATE "${template}"`);
  await c.end();
})().catch((e) => {
  console.error(`clone-db: ${e.message}`);
  process.exit(1);
});
