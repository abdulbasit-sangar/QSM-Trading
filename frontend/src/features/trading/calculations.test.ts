import { acquisitionTotal, formatJpy, normalizeVin, salePreview } from "./calculations";

describe("trading calculations (preview mirror)", () => {
  it("sums itemized acquisition costs", () => {
    expect(acquisitionTotal({
      basePrice: 1_000_000, buyerFee: 15_000, commission: 10_000,
      relatedCharges: 5_000, transportationCost: 30_000,
    })).toBe(1_060_000);
  });
  it("computes profit, margin and status", () => {
    const result = salePreview(1_400_000, 20_000, 10_000, 0, 1_060_000);
    expect(result.netProceeds).toBe(1_370_000);
    expect(result.profitLoss).toBe(310_000);
    expect(result.profitMarginPercent).toBe(22.63);
    expect(result.profitStatus).toBe("PROFIT");
  });
  it("handles loss, break-even and zero net proceeds", () => {
    expect(salePreview(900_000, 0, 0, 10_000, 1_060_000).profitStatus).toBe("LOSS");
    expect(salePreview(860_000, 0, 30_000, 0, 830_000).profitStatus).toBe("BREAK_EVEN");
    expect(salePreview(0, 0, 0, 0, 830_000).profitMarginPercent).toBeNull();
  });
  it("formats JPY and normalizes VIN", () => {
    expect(formatJpy(1_060_000)).toBe("¥1,060,000");
    expect(normalizeVin(" jtdbr32e8-1000001 ")).toBe("JTDBR32E81000001");
  });
});
