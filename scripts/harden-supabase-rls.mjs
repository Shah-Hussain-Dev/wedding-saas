import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const { Pool } = pg;

async function hardenSupabaseRls() {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("❌ ERROR: Neither DIRECT_URL nor DATABASE_URL is defined.");
    process.exit(1);
  }

  const sqlPath = path.resolve(process.cwd(), "prisma", "rls-hardening.sql");
  if (!fs.existsSync(sqlPath)) {
    console.error(`❌ ERROR: Hardening SQL file not found at ${sqlPath}`);
    process.exit(1);
  }

  const sql = fs.readFileSync(sqlPath, "utf-8");

  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  });

  const client = await pool.connect();
  try {
    console.log("🔒 Applying Supabase PostgreSQL RLS & privilege hardening...");
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("COMMIT");

    const rlsRes = await client.query(`
      SELECT tablename, rowsecurity
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename NOT LIKE '\\_prisma\\_%' ESCAPE '\\'
      ORDER BY tablename;
    `);

    const unhardened = rlsRes.rows.filter((r) => !r.rowsecurity);
    if (unhardened.length > 0) {
      throw new Error(
        `RLS still disabled on: ${unhardened.map((r) => r.tablename).join(", ")}`
      );
    }

    const grantRes = await client.query(`
      SELECT table_name, grantee, privilege_type
      FROM information_schema.role_table_grants
      WHERE table_schema = 'public'
        AND grantee IN ('anon', 'authenticated', 'PUBLIC');
    `);

    if (grantRes.rows.length > 0) {
      throw new Error(
        `Unexpected grants remain for anon/authenticated/PUBLIC: ${JSON.stringify(grantRes.rows)}`
      );
    }

    console.log(`✅ RLS enabled and verified on ${rlsRes.rows.length} public tables:`);
    for (const row of rlsRes.rows) {
      console.log(`   - ${row.tablename} (rowsecurity=${row.rowsecurity})`);
    }
    console.log("✅ Zero privileges remain for anon / authenticated / PUBLIC in public schema.");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("❌ Failed to apply RLS hardening:", err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

hardenSupabaseRls();
