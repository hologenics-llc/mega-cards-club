// Expired-token refresh test for src/supabase.ts (mock fetch, no network).
// Compiles supabase.ts to a temp dir with a react stub, seeds an
// expired stored session, and asserts:
//  1. link-email refreshes first and sends the NEW token (never the dead one)
//  2. a 403 bad_jwt on an authed call forces one refresh + retry
//  3. dead refresh token recovers as a fresh guest; friendly message, no raw JSON
// Run: node scripts/test-supabase-session.mjs
import { execSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "mcc-supa-"));
execSync(`npx tsc src/supabase.ts --outDir ${tmp} --module commonjs --target es2022 --moduleResolution node --skipLibCheck --esModuleInterop`, { cwd: root, stdio: "pipe" });
mkdirSync(join(tmp, "node_modules", "react"), { recursive: true });
writeFileSync(join(tmp, "node_modules", "react", "package.json"), JSON.stringify({ name: "react", main: "index.js" }));
writeFileSync(join(tmp, "node_modules", "react", "index.js"),
  "exports.useSyncExternalStore=(sub,get)=>get();\n");

let store = {};
globalThis.window = {
  localStorage: {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = v; },
    removeItem: (k) => { delete store[k]; },
  },
  location: { hash: "", origin: "https://example.test", pathname: "/" },
  history: { replaceState() {} },
};

const calls = [];
let mode = "refresh-ok";
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, init = {}) => {
  const auth = init.headers?.Authorization ?? "";
  calls.push({ url: String(url), method: init.method ?? "GET", auth });
  const u = String(url);
  if (u.includes("grant_type=refresh_token")) {
    if (mode === "refresh-dead") return json({ error: "invalid_grant" }, 400);
    return json({ access_token: "NEW-TOKEN", refresh_token: "NEW-REFRESH", expires_in: 3600, user: { id: "user-1", is_anonymous: true } });
  }
  if (u.endsWith("/auth/v1/signup")) {
    return json({ access_token: "GUEST-TOKEN", refresh_token: "GUEST-REFRESH", expires_in: 3600, user: { id: "guest-2", is_anonymous: true } });
  }
  if (u.endsWith("/auth/v1/user")) {
    if (auth === "Bearer DEAD-TOKEN") return json({ code: 403, error_code: "bad_jwt", msg: "token expired" }, 403);
    return json({ id: "user-1" });
  }
  if (u.includes("/rest/v1/saves")) {
    if (auth === "Bearer DEAD-TOKEN") return json({ code: "PGRST303", message: "JWT expired" }, 401);
    if ((init.method ?? "GET") === "POST") return json([{ updated_at: "2026-12-27T00:00:00Z" }]);
    return json([]);
  }
  return json({}, 404);
};

const require = createRequire(import.meta.url);
let failures = 0;
const check = (name, cond) => { console.log(`${cond ? "PASS" : "FAIL"} ${name}`); if (!cond) failures++; };
const seedExpired = () => {
  store = { "mcc-supabase-session": JSON.stringify({
    accessToken: "DEAD-TOKEN", refreshToken: "OLD-REFRESH",
    expiresAt: Date.now() - 3600_000, userId: "user-1", email: null, isAnonymous: true,
  }) };
};

// 1. Expired stored session: link-email refreshes, sends NEW token only.
seedExpired(); calls.length = 0; mode = "refresh-ok";
delete require.cache[join(tmp, "supabase.js")];
let supa = require(join(tmp, "supabase.js"));
let r = await supa.linkEmailToCloudAccount("rusty@example.com");
check("link-email ok after refresh", r.ok === true);
check("refresh grant called", calls.some((c) => c.url.includes("grant_type=refresh_token")));
check("dead token never sent to /user", !calls.some((c) => c.url.endsWith("/auth/v1/user") && c.auth === "Bearer DEAD-TOKEN"));
check("new token sent to /user", calls.some((c) => c.url.endsWith("/auth/v1/user") && c.auth === "Bearer NEW-TOKEN"));
check("rotated tokens persisted", JSON.parse(store["mcc-supabase-session"]).refreshToken === "NEW-REFRESH");

// 2. Token looks fresh locally but server says 403 bad_jwt: one refresh + retry.
store = { "mcc-supabase-session": JSON.stringify({
  accessToken: "DEAD-TOKEN", refreshToken: "OLD-REFRESH",
  expiresAt: Date.now() + 3600_000, userId: "user-1", email: null, isAnonymous: true,
}) };
calls.length = 0;
delete require.cache[join(tmp, "supabase.js")];
supa = require(join(tmp, "supabase.js"));
const stale = supa.currentCloudSession();
const upserted = await supa.upsertCloudSave(stale, { hello: 1 }, 10, 1);
check("save upsert recovers from 401 via refresh+retry", upserted === "2026-12-27T00:00:00Z");
check("upsert retried with new token", calls.filter((c) => c.url.includes("/rest/v1/saves")).length === 2 &&
  calls.some((c) => c.auth === "Bearer NEW-TOKEN"));

// 3. Dead refresh token: fresh guest recovery, friendly message, no raw JSON.
seedExpired(); calls.length = 0; mode = "refresh-dead";
delete require.cache[join(tmp, "supabase.js")];
supa = require(join(tmp, "supabase.js"));
r = await supa.linkEmailToCloudAccount("rusty@example.com");
check("guest recovery link-email ok", r.ok === true);
check("guest session persisted", JSON.parse(store["mcc-supabase-session"]).userId === "guest-2");
check("message friendly, no raw error JSON", !/bad_jwt|token expired|\{/.test(r.message));

console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASS");
process.exit(failures ? 1 : 0);
