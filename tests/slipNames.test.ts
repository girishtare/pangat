import { describe, expect, it } from "vitest";
import { slipNameSizes } from "../src/lib/slipNames";

describe("names on a printed slip", () => {
  it("leaves ordinary names at their usual sizes", () => {
    for (const [mr, en] of [
      ["पाटील कुटुंब", "Patil Family"],
      ["श्री. व सौ. अनंतराव विश्वनाथ कुलकर्णी", "Mr and Mrs Anantrao Vishwanath Kulkarni"],
      ["डॉ. शांताराम गोपाळराव क्षीरसागर आणि परिवार", "Dr Shantaram Gopalrao Kshirsagar & family"],
    ]) {
      expect(slipNameSizes(mr, en, true)).toEqual({ main: 12.5, sub: 8.5 });
      expect(slipNameSizes(en, null, false).main).toBe(12.5);
    }
  });
  it("sets a very long bilingual name smaller", () => {
    const s = slipNameSizes("पाटील कुटुंब खूप मोठे नाव प्रिंट स्लिप चाचणीसाठी", "Patil Family With A Very Long Household Name For Slip Wrap Check", true);
    expect(s.main).toBeLessThan(12.5);
    expect(s.main).toBeGreaterThanOrEqual(7);
  });
});
