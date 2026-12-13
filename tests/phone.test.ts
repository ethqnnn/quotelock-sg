import { describe, expect, it } from "vitest";
import { formatSgPhoneDisplay, formatSgPhoneInput, isValidSgPhone, normalizeSgPhone, toPayNowMobile } from "@/lib/phone";

describe("normalizeSgPhone", () => {
  it.each([
    ["91234567", "6591234567"],
    ["9123 4567", "6591234567"],
    ["+65 9123 4567", "6591234567"],
    ["6591234567", "6591234567"],
    ["006591234567", "6591234567"],
    ["(+65) 8123-4567", "6581234567"],
    ["61234567", "6561234567"],
    ["31234567", "6531234567"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizeSgPhone(input)).toBe(expected);
  });

  it.each(["", "1234567", "123456789", "21234567", "51234567", "71234567", "01234567", "abcdefgh", "9123456", "912345678"])(
    "rejects %j",
    (input) => {
      expect(normalizeSgPhone(input)).toBeNull();
      expect(isValidSgPhone(input)).toBe(false);
    },
  );

  it("handles null and undefined", () => {
    expect(normalizeSgPhone(null)).toBeNull();
    expect(normalizeSgPhone(undefined)).toBeNull();
  });
});

describe("formatting", () => {
  it("formats as you type", () => {
    expect(formatSgPhoneInput("9")).toBe("9");
    expect(formatSgPhoneInput("9123")).toBe("9123");
    expect(formatSgPhoneInput("91234")).toBe("9123 4");
    expect(formatSgPhoneInput("912345678999")).toBe("9123 4567");
    expect(formatSgPhoneInput("+65 9123 4567")).toBe("9123 4567");
  });
  it("formats for display", () => {
    expect(formatSgPhoneDisplay("6591234567")).toBe("+65 9123 4567");
  });
  it("formats PayNow mobile proxies", () => {
    expect(toPayNowMobile("9123 4567")).toBe("+6591234567");
    expect(toPayNowMobile("123")).toBeNull();
  });
});
