#!/usr/bin/env node
/**
 * Live end-to-end smoke test against a running SlotLock build and a real Supabase project.
 *
 *   npm run build && npm start            # in one terminal (uses .env.local)
 *   npm run smoke                         # in another
 *
 * What it does (all against the real services, no mocks):
 *  1. Creates two throwaway contractor accounts (A and B) with the Supabase admin API.
 *  2. Signs A in through the app's real magic-link route (/auth/confirm?token_hash=...), keeping cookies.
 *  3. Checks a fresh account lands straight on "Create your first quote" (no setup wall), that sending
 *     before the business details exist asks for them, then saves them with the real first-send action.
 *  4. Creates a quote by calling the real createQuoteAction server action over HTTP as A.
 *  5. Opens /q/<id> and the invoice with NO cookies (signed-out visitor, like a homeowner's phone),
 *     checks the content, and checks no private fields (owner id, email) leak into the page.
 *  6. Taps "I've paid" via the real customerQuoteAction (signed out) and checks the status,
 *     then tries a forbidden customer action and checks it is refused.
 *  7. Checks RLS on the live database: B and anonymous clients cannot read A's quote.
 *  8. Stage 3: the /try demo works signed out without touching the database, demo opens are tracked
 *     for a prospect, signup attribution (referral + prospect) works through the real signup trigger,
 *     activation events are logged, and the admin area is hidden from non-admins.
 *  9. Deletes the accounts, test prospect and their analytics events (--keep leaves them).
 *
 * Env: reads .env.local. SMOKE_BASE_URL defaults to http://localhost:3000.
 */
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

// ---------- env ----------
for (const file of [".env.local", ".env"]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}
const BASE = (process.env.SMOKE_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const KEEP = process.argv.includes("--keep");
if (!URL_ || !ANON || !SERVICE) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(2);
}

// ---------- tiny test harness ----------
let failures = 0;
function check(cond, label, detail) {
  if (cond) console.log(`  ✓ ${label}`);
  else {
    failures++;
    console.log(`  ✗ ${label}${detail ? `\n      ${String(detail).slice(0, 400)}` : ""}`);
  }
  return cond;
}
const step = (t) => console.log(`\n${t}`);

// ---------- helpers ----------
const admin = createClient(URL_, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });

class Jar {
  cookies = new Map();
  store(res) {
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      const name = pair.slice(0, i).trim();
      const value = pair.slice(i + 1).trim();
      if (value === "" || /max-age=0/i.test(c)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

async function get(path, jar) {
  const res = await fetch(BASE + path, { redirect: "manual", headers: jar ? { cookie: jar.header() } : {} });
  jar?.store(res);
  return res;
}

/** Calls a Next.js server action the way the browser does, and returns the decoded return value. */
async function callAction(pagePath, actionName, args, jar) {
  const id = actionIds[actionName];
  if (!id) throw new Error(`Server action ${actionName} not found in .next build manifest. Run "npm run build" first.`);
  const res = await fetch(BASE + pagePath, {
    method: "POST",
    redirect: "manual",
    headers: {
      "Next-Action": id,
      "Content-Type": "text/plain;charset=UTF-8",
      Accept: "text/x-component",
      Origin: BASE,
      ...(jar ? { cookie: jar.header() } : {}),
    },
    body: JSON.stringify(args),
  });
  jar?.store(res);
  const text = await res.text();
  // RSC flight rows look like `1:{...}`. The action's return value is the row with an "ok" field.
  for (const line of text.split("\n")) {
    const m = /^[0-9a-f]+:(\{.*\})$/.exec(line.trim());
    if (!m) continue;
    try {
      const v = JSON.parse(m[1]);
      if (v && typeof v === "object" && "ok" in v) return { status: res.status, value: v };
    } catch {
      /* not JSON */
    }
  }
  return { status: res.status, value: null, raw: text.slice(0, 500) };
}

function loadActionIds() {
  const path = ".next/server/server-reference-manifest.json";
  if (!existsSync(path)) return {};
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  const out = {};
  for (const [id, v] of Object.entries(manifest.node ?? {})) out[v.exportedName] = id;
  return out;
}
const actionIds = loadActionIds();

async function createAccount(label) {
  // Resend's test inbox: accepts mail (e.g. the "customer says they paid" email) without real delivery,
  // so smoke runs never create bounces that hurt the sending domain's reputation.
  const email = `delivered+smoke-${label}-${Date.now()}-${randomBytes(3).toString("hex")}@resend.dev`;
  const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw new Error(`createUser ${label}: ${error.message}`);
  return { id: data.user.id, email };
}

async function magicTokenHash(email) {
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw new Error(`generateLink: ${error.message}`);
  return data.properties.hashed_token;
}

/** A supabase-js client signed in as the user (same JWT + RLS as the app's server code uses). */
async function userClient(email) {
  const client = createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.verifyOtp({ type: "email", token_hash: await magicTokenHash(email) });
  if (error) throw new Error(`verifyOtp: ${error.message}`);
  return client;
}

// ---------- run ----------
const created = [];
const createdProspects = [];
try {
  console.log(`SlotLock live smoke test against ${BASE}`);
  const ping = await fetch(BASE + "/").catch(() => null);
  if (!ping) throw new Error(`Cannot reach ${BASE}. Start the app first (npm run build && npm start).`);

  step("1. Sign up two contractors");
  const A = await createAccount("a");
  created.push(A);
  const B = await createAccount("b");
  created.push(B);
  const { data: profA } = await admin.from("profiles").select("id, free_jobs_used").eq("id", A.id).maybeSingle();
  check(profA?.id === A.id, "signup trigger created A's profile");

  step("2. Sign in through the app's magic-link route");
  const jarA = new Jar();
  const confirm = await get(`/auth/confirm?token_hash=${await magicTokenHash(A.email)}&type=email&next=/app`, jarA);
  check(confirm.status === 307 || confirm.status === 302 || confirm.status === 303, `/auth/confirm redirects (${confirm.status})`);
  check(new URL(confirm.headers.get("location") ?? "/", BASE).pathname === "/app", "redirect goes to /app", confirm.headers.get("location"));
  check([...jarA.cookies.keys()].some((k) => k.includes("auth-token")), "session cookie set");

  step("3. First run: no setup wall, business details asked at first send");
  const r1 = await get("/app", jarA);
  const r1Html = await r1.text();
  check(r1.status === 200 && r1Html.includes("Create your first quote"), "new account lands on Create your first quote", `${r1.status} ${r1.headers.get("location")}`);
  const legacy = await get("/onboarding", jarA);
  check(new URL(legacy.headers.get("location") ?? "", BASE).pathname === "/app", "old /onboarding link redirects to /app", `${legacy.status} ${legacy.headers.get("location")}`);

  const early = await callAction(
    "/app",
    "createQuoteAction",
    [{ customer_name: "Mrs Smoke Tan", customer_phone: "9123 4567", service_scope: "Chemical wash", proposed_slot: "Sat, 10:00 AM - 12:00 PM", total: "180", deposit: "30" }],
    jarA,
  );
  check(early.value?.ok === false && early.value?.needsBusiness === true, "sending before business details asks for them (needsBusiness)", JSON.stringify(early.value ?? early.raw));

  const badBiz = await callAction("/app", "saveBusinessAction", [{ company_name: "", paynow_proxy_type: "uen", paynow_proxy_value: "nope" }], jarA);
  check(badBiz.value?.ok === false && badBiz.value?.errors?.company_name && badBiz.value?.errors?.paynow_proxy_value, "business sheet rejects bad input", JSON.stringify(badBiz.value));
  const biz = await callAction("/app", "saveBusinessAction", [{ company_name: "Smoke Test Aircon Pte Ltd", paynow_proxy_type: "uen", paynow_proxy_value: "202234567K" }], jarA);
  check(biz.value?.ok === true, "business sheet saves through saveBusinessAction", JSON.stringify(biz.value ?? biz.raw));

  const clientA = await userClient(A.email);
  const { data: bizRow } = await clientA.from("profiles").select("company_name, uen, paynow_proxy_type, paynow_proxy_value, deposit_percent, service_presets").eq("id", A.id).single();
  check(bizRow?.uen === "202234567K" && bizRow?.paynow_proxy_value === "202234567K", "PayNow UEN also becomes the business UEN", JSON.stringify(bizRow));
  check(bizRow?.deposit_percent === 30 && Array.isArray(bizRow?.service_presets) && bizRow.service_presets.length === 6, "defaults: 30% deposit and 6 service presets (migration 0004)", JSON.stringify(bizRow));
  const { error: waErr } = await clientA.from("profiles").update({ business_whatsapp: "6591234567" }).eq("id", A.id);
  check(!waErr, "optional WhatsApp number saved through RLS as A", waErr?.message);
  const { error: forbidden } = await clientA.from("profiles").update({ subscription_status: "active" }).eq("id", A.id);
  check(Boolean(forbidden), "A cannot give themselves a paid plan (column grant)", "update unexpectedly succeeded");

  step("4. Create a quote with the real createQuoteAction");
  // A weekday a week from now (Singapore date), as the new-quote screen would send it.
  const slotDate = new Date(Date.now() + 8 * 3600_000 + 7 * 86_400_000).toISOString().slice(0, 10);
  const created1 = await callAction(
    "/app",
    "createQuoteAction",
    [{ customer_name: "Mrs Smoke Tan", customer_phone: "9123 4567", service_scope: "Aircon Chemical Wash", slot_date: slotDate, slot_window: "am", total: "180", deposit: "30" }],
    jarA,
  );
  const quote = created1.value?.quote;
  if (!check(created1.value?.ok === true && quote?.id, "createQuoteAction returned ok with a quote", JSON.stringify(created1.value ?? created1.raw))) {
    throw new Error("Cannot continue without a quote");
  }
  check(/^[A-Za-z0-9]{16}$/.test(quote.id), `quote id is 16 random chars (${quote.id})`);
  check(quote.invoice_number === "INV-00001" && quote.status === "pending" && quote.total_cents === 18000 && quote.deposit_cents === 3000, "invoice number, status and cents are right", JSON.stringify(quote));
  check(quote.customer_phone === "6591234567", "phone stored as 65XXXXXXXX");
  check(quote.slot_date === slotDate && quote.slot_window === "am" && /9am/i.test(quote.proposed_slot ?? ""), "structured slot saved (migration 0005) and its label built on the server", JSON.stringify({ d: quote.slot_date, w: quote.slot_window, p: quote.proposed_slot }));
  const badSlot = await callAction("/app", "createQuoteAction", [{ customer_name: "X", customer_phone: "91234567", service_scope: "x", slot_date: slotDate, slot_window: "night", total: "10", deposit: "0" }], jarA);
  check(badSlot.value?.ok === false && badSlot.value?.errors?.proposed_slot, "an unknown time window is rejected", JSON.stringify(badSlot.value));
  const bad = await callAction("/app", "createQuoteAction", [{ customer_name: "", customer_phone: "123", service_scope: "", proposed_slot: "", total: "abc", deposit: "30" }], jarA);
  check(bad.value?.ok === false && bad.value?.errors?.customer_phone, "invalid quote is rejected with field errors", JSON.stringify(bad.value));
  const anonCreate = await callAction("/app", "createQuoteAction", [{ customer_name: "X", customer_phone: "91234567", service_scope: "x", proposed_slot: "x", total: "10", deposit: "0" }]);
  check(anonCreate.value?.ok !== true, "signed-out visitor cannot create quotes", JSON.stringify(anonCreate.value ?? anonCreate.status));

  step("5. Open the quote page as a signed-out visitor");
  const page = await get(`/q/${quote.id}`);
  // React separates adjacent text and values with <!-- --> in server HTML; drop those before matching.
  const html = (await page.text()).replaceAll("<!-- -->", "");
  check(page.status === 200, `/q/${quote.id} returns 200`);
  for (const s of ["Smoke Test Aircon Pte Ltd", "Mrs Smoke Tan", "Aircon Chemical Wash", "S$30", "S$150", "Pay the deposit to lock this slot", "I've paid S$30", "UEN 202234567K", "Copy PayNow number", "INV-00001", "Powered by SlotLock SG"]) {
    check(html.includes(s) || html.includes(s.replace("'", "&#x27;")), `page shows "${s}"`);
  }
  check(html.includes("<svg") && html.includes("PayNow QR"), "PayNow QR is rendered");
  check(!html.includes(A.id), "owner id does not appear in the page");
  check(!html.includes(A.email), "owner email does not appear in the page");
  check(!html.includes("Registered business in Singapore"), "no registered-business badge for an unverified UEN");
  const inv = await get(`/q/${quote.id}/invoice`);
  const invHtml = await inv.text();
  check(inv.status === 200 && invHtml.includes("INV-00001") && invHtml.includes(">Invoice<"), "invoice page renders as plain Invoice (not GST-registered)");
  check(!invHtml.includes("Tax Invoice"), "not titled Tax Invoice");
  const missing = await get("/q/ThisIdDoesNotExist1");
  check((await missing.text()).includes("Quote not found"), "unknown quote id shows Quote not found");

  step("6. Customer taps \"I've paid\" (signed out)");
  const claim = await callAction(`/q/${quote.id}`, "customerQuoteAction", [quote.id, "customer_claim_deposit"]);
  check(claim.value?.ok === true && claim.value.view?.quote?.status === "deposit_claimed", "status is now deposit_claimed", JSON.stringify(claim.value ?? claim.raw));
  check(claim.value && !JSON.stringify(claim.value).includes(A.id), "action response does not leak owner id");
  const again = await callAction(`/q/${quote.id}`, "customerQuoteAction", [quote.id, "customer_claim_deposit"]);
  check(again.value?.ok === false, "a second claim is refused (status moved on)");
  const sneaky = await callAction(`/q/${quote.id}`, "customerQuoteAction", [quote.id, "owner_confirm_deposit"]);
  check(sneaky.value?.ok === false, "customer cannot call an owner action");
  const { data: dbQuote } = await admin.from("quotes").select("status").eq("id", quote.id).single();
  check(dbQuote.status === "deposit_claimed", "database status is deposit_claimed, not past it");

  step("7. Owner confirms with ownerQuoteAction");
  const conf = await callAction("/app", "ownerQuoteAction", [quote.id, "owner_confirm_deposit"], jarA);
  check(conf.value?.ok === true && conf.value.quote?.status === "slot_locked", "owner can confirm: slot_locked", JSON.stringify(conf.value));

  step("8. Row Level Security on the live database");
  const clientB = await userClient(B.email);
  const { data: bRows, error: bErr } = await clientB.from("quotes").select("*").eq("id", quote.id);
  check(!bErr && bRows.length === 0, "contractor B cannot read A's quote", bErr?.message ?? JSON.stringify(bRows));
  const { data: bUpd } = await clientB.from("quotes").update({ status: "cancelled" }).eq("id", quote.id).select();
  check((bUpd ?? []).length === 0, "contractor B cannot update A's quote");
  const anon = createClient(URL_, ANON, { auth: { persistSession: false } });
  const { data: anonRows, error: anonErr } = await anon.from("quotes").select("*").eq("id", quote.id);
  check(Boolean(anonErr) || (anonRows ?? []).length === 0, "anonymous client cannot read quotes directly");
  const { data: anonProfiles, error: anonPErr } = await anon.from("profiles").select("*");
  check(Boolean(anonPErr) || (anonProfiles ?? []).length === 0, "anonymous client cannot read profiles");
  const jarB = new Jar();
  await get(`/auth/confirm?token_hash=${await magicTokenHash(B.email)}&type=email&next=/app`, jarB);
  const steal = await callAction("/app", "ownerQuoteAction", [quote.id, "owner_mark_done"], jarB);
  check(steal.value?.ok === false, "contractor B cannot run owner actions on A's quote", JSON.stringify(steal.value));

  step("9. Stage 3: demo sandbox, prospect tracking, attribution, admin");
  const quoteCount = async () => (await admin.from("quotes").select("id", { count: "exact", head: true })).count;
  const before = await quoteCount();
  const tryPage = await get("/try?company=Smoke%20Demo%20Aircon&phone=81234567");
  const tryHtml = await tryPage.text();
  check(tryPage.status === 200 && tryHtml.includes("Nothing is sent") && tryHtml.includes("Smoke Demo Aircon"), "/try renders signed out with the company name");
  check((await get("/try/q/ThisIdDoesNotExist1")).status === 200, "/try/q/<id> renders signed out (demo quotes load in the browser)");
  check((await quoteCount()) === before, "opening the demo writes no quotes to the database");
  const landing = await (await get("/")).text();
  check(landing.includes("Try it without signing up") && landing.includes("S$390") && landing.includes("Do you ever touch my money?"), "landing page has demo, pricing and FAQ");

  const { data: prospect, error: pErr } = await admin.from("prospects").insert({ company: "Smoke Prospect Aircon", phone: "6581234567" }).select("id").single();
  check(!pErr && prospect?.id, "test prospect created", pErr?.message);
  if (prospect?.id) createdProspects.push(prospect.id);
  const open = await fetch(BASE + "/api/demo/open", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p: prospect.id }) });
  check(open.status === 204, `demo open endpoint answers 204 (${open.status})`);
  const { data: opened } = await admin.from("prospects").select("first_opened_at, open_count").eq("id", prospect.id).single();
  check(opened?.first_opened_at && opened.open_count === 1, "demo open recorded first_opened_at and open_count", JSON.stringify(opened));
  const junk = await fetch(BASE + "/api/demo/open", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{bad" });
  check(junk.status === 204, "demo open endpoint ignores junk input");
  const { error: anonRpcErr } = await anon.rpc("record_prospect_open", { p_id: prospect.id });
  check(Boolean(anonRpcErr), "anonymous client cannot call record_prospect_open directly");
  const { data: anonProspects, error: anonProsErr } = await anon.from("prospects").select("*");
  check(Boolean(anonProsErr) || (anonProspects ?? []).length === 0, "anonymous client cannot read prospects");

  const { data: refA } = await admin.from("profiles").select("referral_code").eq("id", A.id).single();
  const cEmail = `delivered+smoke-c-${Date.now()}-${randomBytes(3).toString("hex")}@resend.dev`;
  const { data: cUser, error: cErr } = await admin.auth.admin.createUser({
    email: cEmail,
    email_confirm: true,
    user_metadata: { ref: refA.referral_code, prospect_id: prospect.id },
  });
  check(!cErr, "referred contractor C signs up with ref + prospect metadata", cErr?.message);
  if (cUser?.user) {
    created.push({ id: cUser.user.id, email: cEmail });
    const { data: profC } = await admin.from("profiles").select("referred_by, referral_credited").eq("id", cUser.user.id).single();
    check(profC?.referred_by === A.id && profC.referral_credited === false, "C is referred by A (not yet credited)", JSON.stringify(profC));
    const { data: pAfter } = await admin.from("prospects").select("signed_up, signed_up_user_id").eq("id", prospect.id).single();
    check(pAfter?.signed_up === true && pAfter.signed_up_user_id === cUser.user.id, "prospect marked signed up by C", JSON.stringify(pAfter));
    const { data: cEvents } = await admin.from("events").select("type, prospect_id").eq("user_id", cUser.user.id);
    check(cEvents?.length === 1 && cEvents[0].type === "signup" && cEvents[0].prospect_id === prospect.id, "signup event logged with the prospect", JSON.stringify(cEvents));
  }

  // Activation events are written after the response (next/server after()), so allow a moment.
  let aEvents = [];
  for (let i = 0; i < 10; i++) {
    aEvents = (await admin.from("events").select("type").eq("user_id", A.id)).data ?? [];
    if (aEvents.length >= 3) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const types = aEvents.map((e) => e.type).sort();
  check(JSON.stringify(types) === JSON.stringify(["first_deposit_confirmed", "first_quote_sent", "signup"]), "A's funnel: signup, first quote sent, first deposit confirmed", JSON.stringify(types));

  const adminPage = await get("/admin/prospects", jarA);
  check(adminPage.status === 404, `/admin/prospects is a 404 for a non-admin contractor (${adminPage.status})`);
  const adminAnon = await get("/admin/prospects");
  check([302, 303, 307].includes(adminAnon.status) && (adminAnon.headers.get("location") ?? "").includes("/login"), "/admin/prospects sends signed-out visitors to /login");
  const exportAsA = await get("/api/admin/prospects/export", jarA);
  check(exportAsA.status === 404, `prospect CSV export is a 404 for a non-admin (${exportAsA.status})`);
  const settings = await (await get("/app/settings", jarA)).text();
  check(settings.includes(`?ref=${refA.referral_code}`), "Settings shows A's referral link");
} catch (e) {
  failures++;
  console.error(`\n✗ Aborted: ${e instanceof Error ? e.message : e}`);
} finally {
  if (!KEEP) {
    // Analytics rows would otherwise outlive the accounts (user_id set null) and inflate the funnel.
    if (created.length) await admin.from("events").delete().in("user_id", created.map((u) => u.id));
    if (createdProspects.length) {
      await admin.from("events").delete().in("prospect_id", createdProspects);
      await admin.from("prospects").delete().in("id", createdProspects);
    }
    // Phase 9: the test accounts' ledger rows (registered at sign-in), so deleting them leaves nothing behind.
    // Ignored before migration 0010 (no table).
    if (created.length) await admin.from("identity_ledger").delete().in("profile_id", created.map((u) => u.id)).then(() => undefined, () => undefined);
    for (const u of created) await admin.auth.admin.deleteUser(u.id).catch(() => undefined);
    if (created.length) console.log(`\nCleaned up ${created.length} test account(s).`);
  } else if (created.length) {
    console.log(`\nKept test accounts: ${created.map((u) => u.email).join(", ")}`);
  }
  console.log(failures === 0 ? "\nSMOKE TEST PASSED" : `\nSMOKE TEST FAILED (${failures} problem(s))`);
  process.exit(failures === 0 ? 0 : 1);
}
