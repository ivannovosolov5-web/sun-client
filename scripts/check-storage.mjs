// Run inside the deployment with its own database bindings.
const url = process.env.TURSO_DATABASE_URL;
const token = process.env.TURSO_AUTH_TOKEN;
if (!url || !token) throw new Error('Configure TURSO_DATABASE_URL and TURSO_AUTH_TOKEN for this deployment.');
const db = new URL(url);
if (db.protocol !== 'libsql:' || !db.hostname.endsWith('.turso.io') || db.username || db.password || db.search || db.port) {
  throw new Error('Expected a hosted Turso libsql URL.');
}
const statements = ['BEGIN IMMEDIATE', 'SELECT 1', 'ROLLBACK'];
const response = await fetch('https://' + db.hostname + '/v2/pipeline', {
  method: 'POST',
  redirect: 'error',
  signal: AbortSignal.timeout(20000),
  headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
  body: JSON.stringify({ requests: statements.map(sql => ({ type: 'execute', stmt: { sql } })) })
});
if (!response.ok) throw new Error('Storage check returned HTTP ' + response.status);
const { results } = await response.json();
if (results?.length !== statements.length || results.some(r => r.type !== 'ok') ||
    results[1].response?.result?.rows?.[0]?.[0]?.value !== '1') {
  throw new Error('Database transaction check failed.');
}
console.log('Database transaction verified.');
