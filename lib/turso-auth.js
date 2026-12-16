const { createClient } = require('@libsql/client/web');

const schema = [
  "CREATE TABLE IF NOT EXISTS sun_users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, username TEXT NOT NULL, username_key TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, digest TEXT NOT NULL, created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))",
  "CREATE TABLE IF NOT EXISTS sun_profile_numbers (user_id TEXT PRIMARY KEY REFERENCES sun_users(id) ON DELETE CASCADE, uid integer NOT NULL UNIQUE CHECK (uid BETWEEN 10000 AND 99999))",
  "CREATE TABLE IF NOT EXISTS sun_subscriptions (license_id text PRIMARY KEY, user_id TEXT NOT NULL REFERENCES sun_users(id), device text NOT NULL, valid_until bigint NOT NULL, revoked integer NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS sun_sessions (digest TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES sun_users(id), kind TEXT NOT NULL, expires INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS sun_pairs (id TEXT PRIMARY KEY, challenge TEXT NOT NULL, user_id TEXT REFERENCES sun_users(id), expires INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS sun_rate (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires INTEGER NOT NULL)"
];
let ready;

schema.push(...require('./community').schema.map(sql=>translate(sql).replace(/uuid/g,'TEXT')));
function translate(sql) {
  return sql.replace(/sun_private\./g, '')
    .replace("now()+interval '180 days'", "(unixepoch()+15552000)")
    .replace("now()+interval '12 hours'", "(unixepoch()+43200)")
    .replace("now()+interval '5 minutes'", "(unixepoch()+300)")
    .replace("now()+$2*interval '1 minute'", "(unixepoch()+$2*60)")
    .replace(/now\(\)/g, 'unixepoch()')
    .replace(/\$(\d+)/g, '?$1');
}

function connectTurso() {
  return ready ??= open().catch(error => { ready = null; throw error; });
}

async function open() {
  const client = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
  try { await client.batch(schema, 'write'); }
  catch (error) { client.close(); throw error; }
  return {
    async query(sql, args = []) {
      const statements = translate(sql).split(';').map(statement => statement.trim()).filter(Boolean);
      if (statements.length > 1) {
        await client.batch(statements, 'write');
        return { rows: [], rowCount: 0 };
      }
      const result = await client.execute({ sql: statements[0], args });
      return { rows: result.rows, rowCount: result.rows.length || result.rowsAffected };
    },
    async consumePair(id, challenge, sessionDigest) {
      const result = await client.batch([
        { sql: "INSERT INTO sun_sessions SELECT ?,user_id,'desktop',unixepoch()+43200 FROM sun_pairs WHERE id=? AND challenge=? AND expires>unixepoch() AND user_id IS NOT NULL", args: [sessionDigest,id,challenge] },
        { sql: "DELETE FROM sun_pairs WHERE id=? AND EXISTS (SELECT 1 FROM sun_sessions WHERE digest=?)", args: [id,sessionDigest] },
        { sql: "SELECT u.* FROM sun_sessions s JOIN sun_users u ON u.id=s.user_id WHERE s.digest=?", args: [sessionDigest] }
      ], 'write');
      return result[2].rows[0];
    }
  };
}

module.exports = { connectTurso };
