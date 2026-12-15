/** Redesign Phase 3: app shell routing, quote units, status chips. */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { navForPath } from "@/components/app/app-shell";
import { statusChip } from "@/components/dashboard/status-chip";
import { clampUnits, MAX_UNITS, scopeWithUnits, totalForUnits } from "@/lib/presets";
import { QUOTE_STATUSES } from "@/lib/types";
import { greetingName, quoteMessage } from "@/lib/whatsapp";

const ROOT = join(__dirname, "..");

describe("app shell", () => {
  it("highlights the right tab for every app route", () => {
    expect(navForPath("/app")).toBe("quotes");
    expect(navForPath("/app/new")).toBe("new");
    expect(navForPath("/app/money")).toBe("money");
    expect(navForPath("/app/settings")).toBe("settings");
    expect(navForPath("/app/upgrade")).toBe("settings");
  });

  it("every tab has a page, a loading state, and the app has an error state", () => {
    for (const dir of ["", "new", "money", "settings", "upgrade"]) {
      expect(existsSync(join(ROOT, "app", "app", dir, "page.tsx")), `${dir} page`).toBe(true);
      expect(existsSync(join(ROOT, "app", "app", dir, "loading.tsx")), `${dir} loading`).toBe(true);
    }
    expect(existsSync(join(ROOT, "app", "app", "error.tsx"))).toBe(true);
  });
});

describe("units on a quote", () => {
  it("adds the unit count to the service line once, and only for more than one unit", () => {
    expect(scopeWithUnits("Chemical wash", 1)).toBe("Chemical wash");
    expect(scopeWithUnits("Chemical wash", 3)).toBe("Chemical wash (3 units)");
    expect(scopeWithUnits("  Chemical   wash ", 2)).toBe("Chemical wash (2 units)");
    expect(scopeWithUnits("Chemical wash (2 units)", 3)).toBe("Chemical wash (2 units)");
    expect(scopeWithUnits("", 3)).toBe("");
  });

  it("multiplies the unit price in integer cents and rejects bad input", () => {
    expect(totalForUnits(8000, 3)).toBe(24000);
    expect(totalForUnits(8050, 3)).toBe(24150);
    expect(totalForUnits(null, 3)).toBeNull();
    expect(totalForUnits(0, 3)).toBeNull();
    expect(totalForUnits(-100, 2)).toBeNull();
    expect(totalForUnits(10.5, 2)).toBeNull();
    expect(totalForUnits(9_000_000, 2)).toBeNull(); // over the S$100,000 cap
  });

  it("keeps units between 1 and the max", () => {
    expect(clampUnits(0)).toBe(1);
    expect(clampUnits(-4)).toBe(1);
    expect(clampUnits("abc")).toBe(1);
    expect(clampUnits(2.6)).toBe(3);
    expect(clampUnits(999)).toBe(MAX_UNITS);
  });
});

describe("status chips", () => {
  it("every status has a label, and ghosted quotes escalate from wait to overdue", () => {
    for (const s of QUOTE_STATUSES) expect(statusChip(s, "fresh").label.length).toBeGreaterThan(0);
    expect(statusChip("pending", "fresh").tone).toBe("neutral");
    expect(statusChip("pending", "amber").tone).toBe("wait");
    expect(statusChip("pending", "red").tone).toBe("overdue");
    expect(statusChip("deposit_claimed", "fresh").label).toBe("Check payment");
  });
});

describe("WhatsApp greeting", () => {
  it("never greets a customer by their title alone", () => {
    expect(greetingName("Mrs Tan")).toBe("Mrs Tan");
    expect(greetingName("mdm  Siti Aminah")).toBe("mdm Siti");
    expect(greetingName("Dr. Lim Wei")).toBe("Dr. Lim");
    expect(greetingName("Tan Ah Kow")).toBe("Tan Ah Kow");
    expect(greetingName("  Jason ")).toBe("Jason");
    const msg = quoteMessage({ customerName: "Mrs Tan", companyName: "Apex", serviceScope: "Wash", proposedSlot: "Sat", totalCents: 8000, depositCents: 2400, link: "x" });
    expect(msg.startsWith("Hi Mrs Tan, thank you")).toBe(true);
  });
});
