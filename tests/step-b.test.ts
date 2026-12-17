/** Design Step B: languages. */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..");
const migration = (f: string) => readFileSync(join(ROOT, "supabase", "migrations", f), "utf8");

describe("migration 0006 (PGlite)", () => {
  const SHIM = `
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  `;
  const ME = "77777777-7777-7777-7777-777777777777";
  const OTHER = "88888888-8888-8888-8888-888888888888";
  const BEFORE = ["0001_init.sql", "0002_stage3.sql", "0003_digest_once_per_day.sql", "0004_quote_defaults.sql", "0005_structured_slot.sql"];
  let db: PGlite;

  const asMe = () => db.exec(`reset role; select set_config('request.jwt.claim.sub', '${ME}', false); set role authenticated;`);
  const insert = (id: string, lang: string | null) =>
    db.query<{ customer_language: string }>(
      `insert into public.quotes (id, customer_name, customer_phone, service_scope, proposed_slot, total_cents, deposit_cents${lang ? ", customer_language" : ""})
       values ($1, 'Mrs Tan', '6591234567', 'Wash', 'Fri 18 Dec, 9am – 12pm', 24000, 7200${lang ? ", $2" : ""}) returning customer_language`,
      lang ? [id, lang] : [id],
    );

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(SHIM);
    for (const f of BEFORE) await db.exec(migration(f));
    await db.exec(`insert into auth.users (id, email) values ('${ME}', 'me@example.com'), ('${OTHER}', 'other@example.com');`);
    // A quote sent before 0006.
    await asMe();
    await db.exec(
      `insert into public.quotes (id, customer_name, customer_phone, service_scope, proposed_slot, total_cents, deposit_cents)
       values ('LangQuoteAAAAAAAAAAA0', 'Mrs Tan', '6591234567', 'Wash', 'Fri 18 Dec, 9am – 12pm', 24000, 7200)`,
    );
    await db.exec("reset role;");
    await db.exec(migration("0006_languages.sql"));
    await db.exec(migration("0006_languages.sql")); // safe to re-run
    await asMe();
  });
  afterAll(async () => {
    await db.close();
  });

  it("existing quotes and profiles become English", async () => {
    expect((await db.query(`select customer_language from public.quotes where id = 'LangQuoteAAAAAAAAAAA0'`)).rows[0]).toEqual({ customer_language: "en" });
    expect((await db.query(`select ui_language from public.profiles where id = '${ME}'`)).rows[0]).toEqual({ ui_language: "en" });
  });

  it("a contractor can change their app language, but only to a supported one", async () => {
    await db.exec(`update public.profiles set ui_language = 'zh' where id = '${ME}'`);
    expect((await db.query(`select ui_language from public.profiles where id = '${ME}'`)).rows[0]).toEqual({ ui_language: "zh" });
    await expect(db.exec(`update public.profiles set ui_language = 'fr' where id = '${ME}'`)).rejects.toThrow(/profiles_ui_language_valid/);
  });

  it("a new quote without a language gets the contractor's language, not English", async () => {
    await db.exec(`update public.profiles set ui_language = 'ms' where id = '${ME}'`);
    expect((await insert("LangQuoteAAAAAAAAAAA1", null)).rows[0]).toEqual({ customer_language: "ms" });
  });

  it("the app can choose another language per quote, from the four only", async () => {
    expect((await insert("LangQuoteAAAAAAAAAAA2", "ta")).rows[0]).toEqual({ customer_language: "ta" });
    await expect(insert("LangQuoteAAAAAAAAAAA3", "fr")).rejects.toThrow(/quotes_customer_language_valid/);
  });

  it("the language of a sent quote cannot be changed", async () => {
    await expect(db.exec(`update public.quotes set customer_language = 'en' where id = 'LangQuoteAAAAAAAAAAA1'`)).rejects.toThrow(/permission denied/);
  });
});

// ---------------------------------------------------------------------------------------------------
// The language layer: dictionaries, dates, job text and messages.
// ---------------------------------------------------------------------------------------------------
import { dict, LANGS, langFromPreferences, serverErrors, serverText, serviceName, toLang } from "@/lib/i18n";
import { clockTime, dayLabel, fullDate, slotText, windowRange } from "@/lib/i18n/dates";
import { en } from "@/lib/i18n/en";
import { jobText } from "@/lib/presets";
import { quoteSlotText } from "@/lib/slots";
import { statusLine } from "@/lib/status-line";
import { quoteMessage } from "@/lib/whatsapp";

/** Every key path of a dictionary, with the arity of each function ("home.hello()1"). */
function shape(obj: unknown, prefix = ""): string[] {
  if (typeof obj === "function") return [`${prefix}()${obj.length}`];
  if (Array.isArray(obj)) return [`${prefix}[${obj.length}]`];
  if (obj && typeof obj === "object") return Object.entries(obj).flatMap(([k, v]) => shape(v, prefix ? `${prefix}.${k}` : k));
  return [prefix];
}

describe("dictionaries", () => {
  const base = shape({ ...en, server: {} }).sort();
  for (const lang of LANGS.filter((l) => l !== "en")) {
    it(`${lang} has exactly the English keys, with the same function arities`, () => {
      expect(shape({ ...dict(lang), server: {} }).sort()).toEqual(base);
    });
    it(`${lang} has no empty strings`, () => {
      const empty: string[] = [];
      const walk = (o: unknown, p: string) => {
        if (typeof o === "string" && !o.trim()) empty.push(p);
        else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) walk(v, `${p}.${k}`);
      };
      walk(dict(lang), lang);
      expect(empty).toEqual([]);
    });
    it(`${lang} translates every server message key into text that is not English`, () => {
      const server = dict(lang).server;
      expect(Object.keys(server).length).toBeGreaterThan(20);
      for (const [k, v] of Object.entries(server)) expect(v, k).not.toBe(k);
    });
  }
});

describe("choosing a language", () => {
  it("reads Accept-Language with q values", () => {
    expect(langFromPreferences("zh-CN,zh;q=0.9,en;q=0.8")).toBe("zh");
    expect(langFromPreferences("en-GB,en;q=0.9,zh;q=0.8")).toBe("en");
    expect(langFromPreferences("fr-FR,ms;q=0.7,en;q=0.5")).toBe("ms");
    expect(langFromPreferences("ta-IN")).toBe("ta");
    expect(langFromPreferences("en;q=0.2,ta;q=0.9")).toBe("ta");
    expect(langFromPreferences("id-ID")).toBe("en");
    expect(langFromPreferences("")).toBe("en");
    expect(langFromPreferences(null)).toBe("en");
  });
  it("reads navigator.languages", () => {
    expect(langFromPreferences(["zh-Hans-SG", "en-SG"])).toBe("zh");
    expect(langFromPreferences(["de", "fr"])).toBe("en");
  });
  it("falls back to English for anything unknown", () => {
    expect(toLang("ms")).toBe("ms");
    expect(toLang("fr")).toBe("en");
    expect(toLang(undefined)).toBe("en");
  });
});

describe("dates and slots per language (DESIGN-SPEC section 6)", () => {
  // 2026-12-17 is a Thursday.
  it("English: Thu 17 Dec, 9am – 12pm", () => {
    expect(slotText("2026-12-17", "am", "en")).toBe("Thu 17 Dec, 9am – 12pm");
    expect(dayLabel("2026-12-17", "en")).toBe("Thu 17 Dec");
  });
  it("Chinese: 12月17日（周四）9:00 – 12:00, no comma", () => {
    expect(slotText("2026-12-17", "am", "zh")).toBe("12月17日（周四）9:00 – 12:00");
  });
  it("Malay and Tamil use the 24-hour clock", () => {
    expect(windowRange("pm", "ms")).toMatch(/^\d{1,2}:00 – \d{2}:00$/);
    expect(windowRange("pm", "ta")).toMatch(/^\d{1,2}:00 – \d{2}:00$/);
    expect(slotText("2026-12-17", "am", "ms")).toContain("Khamis");
    expect(slotText("2026-12-17", "am", "ms")).toContain("9:00 – 12:00");
  });
  it("never joins with a middle dot", () => {
    for (const l of LANGS) for (const w of ["am", "pm", "eve"] as const) expect(slotText("2026-12-19", w, l)).not.toContain(" · ");
  });
  it("full dates", () => {
    expect(fullDate("2026-12-17T04:00:00Z", "en")).toBe("17 Dec 2026");
    expect(fullDate("2026-12-17T04:00:00Z", "zh")).toBe("2026年12月17日");
    expect(fullDate(null, "zh")).toBe("");
  });
  it("clock times for the hold line (Step D)", () => {
    expect(clockTime("2026-12-18T07:15:00Z", "en")).toBe("3:15pm");
    expect(clockTime("2026-12-18T07:15:00Z", "ms")).toBe("15:15");
  });
  it("a quote's slot is shown in the reader's language, from the structured slot", () => {
    const q = { slot_date: "2026-12-17", slot_window: "am" as const, proposed_slot: "Thu 17 Dec, 9am – 12pm" };
    expect(quoteSlotText(q, "zh")).toBe("12月17日（周四）9:00 – 12:00");
    expect(quoteSlotText({ slot_date: null, slot_window: null, proposed_slot: "Tomorrow, 2pm" }, "zh")).toBe("Tomorrow, 2pm");
  });
});

describe("job text and service names", () => {
  it("Chinese puts the count after the service", () => {
    expect(jobText("化学清洗", 3, "zh")).toBe("化学清洗 × 3");
    expect(jobText("Chemical wash", 3, "en")).toBe("3 × Chemical wash");
    expect(jobText("Cuci kimia", 1, "ms")).toBe("Cuci kimia");
  });
  it("translates default service names only", () => {
    expect(serviceName("Chemical wash", "zh")).not.toBe("Chemical wash");
    expect(serviceName("chemical wash", "ms")).toBe(serviceName("Chemical wash", "ms"));
    expect(serviceName("Replace drain pipe", "zh")).toBe("Replace drain pipe");
    expect(serviceName("Chemical wash", "en")).toBe("Chemical wash");
  });
});

describe("messages and status lines", () => {
  const msg = {
    customerName: "Mrs Tan",
    companyName: "Apex Aircon",
    job: "化学清洗 × 3",
    slot: "12月17日（周四）9:00 – 12:00",
    totalCents: 15000,
    depositCents: 3000,
    link: "https://example.test/q/abc",
  };
  it("writes the quote message in Chinese, ending with the link", () => {
    const text = quoteMessage(msg, "zh");
    expect(text).toContain("Apex Aircon");
    expect(text).toContain("化学清洗 × 3");
    expect(text).toContain("S$30");
    expect(text.split("\n").at(-1)).toBe(msg.link);
    expect(text).not.toContain("Hi ");
  });
  it("each language gives a different message with the same facts", () => {
    const texts = LANGS.map((l) => quoteMessage(msg, l));
    expect(new Set(texts).size).toBe(4);
    for (const t of texts) {
      expect(t).toContain("S$150");
      expect(t).toContain(msg.link);
    }
  });
  it("status lines follow the app language", () => {
    const q = { status: "pending" as const, deposit_cents: 3000, total_cents: 15000, sent_at: "2026-12-15T02:00:00Z", deposit_claimed_at: null, slot_locked_at: null, job_done_at: null, balance_claimed_at: null, balance_paid_at: null, cancelled_at: null, last_chased_at: null };
    const now = new Date("2026-12-17T02:00:00Z");
    const e = statusLine(q as never, now, 0, "en").text;
    const z = statusLine(q as never, now, 0, "zh").text;
    expect(e).not.toBe(z);
    expect(z).toMatch(/[一-鿿]/);
  });
  it("translates English server messages and leaves unknown ones as they are", () => {
    const zh = dict("zh");
    const known = Object.keys(zh.server)[0];
    expect(serverText(zh, known)).toBe(zh.server[known]);
    expect(serverText(zh, "Something new")).toBe("Something new");
    expect(serverText(zh, null)).toBe("");
    expect(serverErrors(zh, { a: known })).toEqual({ a: zh.server[known] });
  });
});
