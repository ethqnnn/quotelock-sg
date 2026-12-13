import { describe, expect, it } from "vitest";
import { buildPayNowPayload, crc16ccitt, isPayNowCrcValid, parseTlv, sanitizeMerchantName, tlv } from "@/lib/paynow";

const NOW = new Date("2026-12-13T04:00:00Z"); // 12:00 noon in Singapore

/** Independent bit-by-bit reference implementation to cross-check the production CRC. */
function referenceCrc(s: string): string {
  let crc = 0xffff;
  for (const ch of Buffer.from(s, "latin1")) {
    for (let i = 7; i >= 0; i--) {
      const bit = ((ch >> i) & 1) ^ ((crc >> 15) & 1);
      crc = (crc << 1) & 0xffff;
      if (bit) crc ^= 0x1021;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

describe("crc16ccitt", () => {
  it("matches the standard CRC-16/CCITT-FALSE check value", () => {
    expect(crc16ccitt("123456789")).toBe("29B1");
  });
  it("returns 4 uppercase hex chars, zero padded", () => {
    expect(crc16ccitt("")).toBe("FFFF");
    expect(crc16ccitt("A")).toMatch(/^[0-9A-F]{4}$/);
    expect(crc16ccitt("A")).toBe("B915");
  });
  it("agrees with an independent implementation on many strings", () => {
    for (let i = 0; i < 200; i++) {
      const s = Array.from({ length: i }, (_, j) => String.fromCharCode(32 + ((i * 7 + j * 13) % 95))).join("");
      expect(crc16ccitt(s)).toBe(referenceCrc(s));
    }
  });
});

describe("tlv", () => {
  it("length-prefixes with two digits", () => {
    expect(tlv("00", "01")).toBe("000201");
    expect(tlv("59", "A")).toBe("5901A");
    expect(tlv("26", "x".repeat(42))).toBe(`2642${"x".repeat(42)}`);
  });
  it("rejects values over 99 chars", () => {
    expect(() => tlv("59", "x".repeat(100))).toThrow();
  });
});

describe("buildPayNowPayload", () => {
  const base = {
    proxyType: "uen" as const,
    proxyValue: "202234567k",
    amountCents: 3000,
    merchantName: "Apex Aircon Servicing Pte Ltd",
    reference: "INV-00001",
    now: NOW,
  };

  it("produces the exact expected payload for a UEN proxy", () => {
    const body =
      "000201" +
      "010212" +
      "2649" + "0009SG.PAYNOW" + "01012" + "0210202234567K" + "03010" + "040820270112" +
      "52040000" +
      "5303702" +
      "540530.00" +
      "5802SG" +
      "5925Apex Aircon Servicing Pte" +
      "6009Singapore" +
      "62130109INV-00001" +
      "6304";
    const payload = buildPayNowPayload(base);
    expect(payload).toBe(body + referenceCrc(body));
  });

  it("encodes every top-level tag with correct length prefixes", () => {
    const tags = parseTlv(buildPayNowPayload(base));
    expect(tags["00"]).toBe("01");
    expect(tags["01"]).toBe("12");
    expect(tags["52"]).toBe("0000");
    expect(tags["53"]).toBe("702");
    expect(tags["54"]).toBe("30.00");
    expect(tags["58"]).toBe("SG");
    expect(tags["59"]).toBe("Apex Aircon Servicing Pte");
    expect(tags["59"].length).toBe(25);
    expect(tags["60"]).toBe("Singapore");
    expect(parseTlv(tags["62"])["01"]).toBe("INV-00001");
    const mai = parseTlv(tags["26"]);
    expect(mai).toEqual({ "00": "SG.PAYNOW", "01": "2", "02": "202234567K", "03": "0", "04": "20270112" });
  });

  it("uses proxy type 0 and +65 format for mobile numbers", () => {
    const mai = parseTlv(parseTlv(buildPayNowPayload({ ...base, proxyType: "mobile", proxyValue: "9123 4567" }))["26"]);
    expect(mai["01"]).toBe("0");
    expect(mai["02"]).toBe("+6591234567");
  });

  it("formats amounts with exactly 2 decimals and no float error", () => {
    const amount = (cents: number) => parseTlv(buildPayNowPayload({ ...base, amountCents: cents }))["54"];
    expect(amount(1)).toBe("0.01");
    expect(amount(10)).toBe("0.10");
    expect(amount(3000)).toBe("30.00");
    expect(amount(12345)).toBe("123.45");
    expect(amount(1999)).toBe("19.99");
    expect(amount(100000000 / 100)).toBe("10000.00");
  });

  it("has a valid CRC and ends with 6304 + 4 hex chars", () => {
    const p = buildPayNowPayload(base);
    expect(p).toMatch(/6304[0-9A-F]{4}$/);
    expect(isPayNowCrcValid(p)).toBe(true);
    expect(isPayNowCrcValid(p.slice(0, -1) + (p.endsWith("0") ? "1" : "0"))).toBe(false);
  });

  it("omits expiry when null and honours an explicit expiry", () => {
    expect(parseTlv(parseTlv(buildPayNowPayload({ ...base, expiry: null }))["26"])["04"]).toBeUndefined();
    expect(parseTlv(parseTlv(buildPayNowPayload({ ...base, expiry: "20261231" }))["26"])["04"]).toBe("20261231");
  });

  it("omits tag 62 without a reference and truncates long references", () => {
    expect(parseTlv(buildPayNowPayload({ ...base, reference: undefined }))["62"]).toBeUndefined();
    const ref = parseTlv(parseTlv(buildPayNowPayload({ ...base, reference: "X".repeat(40) }))["62"])["01"];
    expect(ref.length).toBe(25);
  });

  it("rejects bad input", () => {
    expect(() => buildPayNowPayload({ ...base, amountCents: 0 })).toThrow();
    expect(() => buildPayNowPayload({ ...base, amountCents: 10.5 })).toThrow();
    expect(() => buildPayNowPayload({ ...base, proxyType: "mobile", proxyValue: "12345678" })).toThrow();
    expect(() => buildPayNowPayload({ ...base, proxyValue: "bad uen!" })).toThrow();
  });

  it("strips non-ASCII characters from the merchant name", () => {
    expect(sanitizeMerchantName("Café Cool’s Aircon ❄️")).toBe("Cafe Cool's Aircon");
  });
});
