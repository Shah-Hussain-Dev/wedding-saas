import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Supabase RLS & Application Security Hardening", async (t) => {
  await t.test("prisma/rls-hardening.sql enables RLS and revokes anon/authenticated access", () => {
    const sqlPath = path.resolve("prisma/rls-hardening.sql");
    assert.ok(fs.existsSync(sqlPath), "prisma/rls-hardening.sql must exist");
    const sql = fs.readFileSync(sqlPath, "utf8");

    assert.match(sql, /ENABLE ROW LEVEL SECURITY/i, "Must enable RLS on public tables");
    assert.match(sql, /TO anon, authenticated/i, "Must target anon and authenticated roles");
    assert.match(sql, /USING \(false\) WITH CHECK \(false\)/i, "Must deny all rows to PostgREST API roles");
    assert.match(sql, /REVOKE ALL ON TABLE/i, "Must revoke direct table grants");
    assert.match(sql, /ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public/i, "Must harden future table defaults");
  });

  await t.test("scripts/harden-supabase-rls.mjs exists and is wired into scripts/deploy.sh", () => {
    const scriptPath = path.resolve("scripts/harden-supabase-rls.mjs");
    const deployPath = path.resolve("scripts/deploy.sh");
    assert.ok(fs.existsSync(scriptPath), "scripts/harden-supabase-rls.mjs must exist");
    assert.ok(fs.existsSync(deployPath), "scripts/deploy.sh must exist");

    const scriptContent = fs.readFileSync(scriptPath, "utf8");
    const deployContent = fs.readFileSync(deployPath, "utf8");

    assert.match(scriptContent, /rowsecurity/, "Must verify rowsecurity on public tables");
    assert.match(scriptContent, /role_table_grants/, "Must verify zero grants remain for anon/authenticated/PUBLIC");
    assert.match(deployContent, /node scripts\/harden-supabase-rls\.mjs/, "deploy.sh must enforce RLS after prisma db push");
  });

  await t.test("DELETE /api/invitations/[id] enforces authentication and ownership", () => {
    const routePath = path.resolve("app/api/invitations/[id]/route.ts");
    const content = fs.readFileSync(routePath, "utf8");
    const deleteBlock = content.slice(content.indexOf("export async function DELETE"));

    assert.match(deleteBlock, /getServerSession\(authOptions\)/, "DELETE must check NextAuth session");
    assert.match(deleteBlock, /status:\s*401/, "DELETE must return 401 when unauthenticated");
    assert.match(deleteBlock, /status:\s*403/, "DELETE must return 403 when caller is not owner or admin");
    assert.match(deleteBlock, /isUserAdmin\(sessionEmail\)/, "DELETE must verify owner or admin");
  });

  await t.test("POST /api/payments/verify fails closed in production when secret is missing", () => {
    const routePath = path.resolve("app/api/payments/verify/route.ts");
    const content = fs.readFileSync(routePath, "utf8");

    assert.match(content, /process\.env\.NODE_ENV !== "production"/, "Sandbox signature bypass must be restricted to non-production");
    assert.match(content, /status:\s*500/, "Missing RAZORPAY_KEY_SECRET in production must fail closed with 500");
  });

  await t.test("POST /api/upload validates MIME type, file size, and folder path", () => {
    const routePath = path.resolve("app/api/upload/route.ts");
    const content = fs.readFileSync(routePath, "utf8");

    assert.match(content, /ALLOWED_UPLOAD_MIME_TYPES/, "Upload route must enforce MIME allowlist");
    assert.match(content, /MAX_UPLOAD_BYTES/, "Upload route must enforce max file size");
    assert.match(content, /sanitizeUploadFolder/, "Upload route must sanitize Cloudinary folder");
    assert.ok(!content.includes('"image/svg+xml"'), "Must not allow SVG uploads (XSS risk)");
  });

  await t.test("lib/auth.ts does not fall back to hardcoded dev secret in production", () => {
    const authPath = path.resolve("lib/auth.ts");
    const content = fs.readFileSync(authPath, "utf8");

    assert.match(
      content,
      /process\.env\.NODE_ENV !== "production"\s*\?\s*"unfold_wedding_secret_key_2026_dev_mode"\s*:\s*undefined/,
      "Hardcoded dev secret must only be used outside production"
    );
  });

  await t.test("next.config.ts sets standard HTTP security headers", () => {
    const configPath = path.resolve("next.config.ts");
    const content = fs.readFileSync(configPath, "utf8");

    assert.match(content, /X-Content-Type-Options/, "Must set X-Content-Type-Options");
    assert.match(content, /X-Frame-Options/, "Must set X-Frame-Options");
    assert.match(content, /Referrer-Policy/, "Must set Referrer-Policy");
    assert.match(content, /Permissions-Policy/, "Must set Permissions-Policy");
  });
});
