export interface TaxLineItem {
  label: string;
  amount: number;
}

export interface CouponInput {
  code: string;
  discountType: "PERCENT" | "FIXED";
  discountValue: number;
  minAmount?: number;
}

export interface PriceBreakdown {
  baseAmount: number;
  discountAmount: number;
  couponCode: string | null;
  discountedTicketAmount: number;
  convenienceFee: number;
  taxAmount: number;
  taxBreakdown: TaxLineItem[];
  totalAmount: number;
}

export function round2(n: number): number {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function formatInr(n: number): string {
  const num = Number(n || 0);
  return num.toLocaleString("en-IN", {
    minimumFractionDigits: Number.isInteger(num) ? 2 : 2,
    maximumFractionDigits: 2,
  });
}

export function calculateOrderPricing(params: {
  basePrice: number;
  convenienceFee?: number;
  taxRatePercent?: number;
  taxLabel?: string;
  taxApplyOn?: "TICKET_AND_FEE" | "FEE_ONLY" | string;
  coupon?: CouponInput | null;
}): PriceBreakdown {
  const baseAmount = round2(Math.max(0, Number(params.basePrice || 0)));

  let discountAmount = 0;
  let couponCode: string | null = null;

  if (params.coupon && baseAmount > 0) {
    const minReq = Number(params.coupon.minAmount || 0);
    if (baseAmount >= minReq) {
      couponCode = params.coupon.code.toUpperCase();
      if (params.coupon.discountType === "PERCENT") {
        discountAmount = round2(Math.min(baseAmount, baseAmount * (Number(params.coupon.discountValue) / 100)));
      } else {
        discountAmount = round2(Math.min(baseAmount, Math.max(0, Number(params.coupon.discountValue))));
      }
    }
  }

  const discountedTicketAmount = round2(Math.max(0, baseAmount - discountAmount));
  const convenienceFee =
    discountedTicketAmount > 0 ? round2(Math.max(0, Number(params.convenienceFee || 0))) : 0;

  const taxRate = Math.max(0, Number(params.taxRatePercent || 0));
  const applyOn = params.taxApplyOn === "FEE_ONLY" ? "FEE_ONLY" : "TICKET_AND_FEE";
  const taxableBase =
    applyOn === "FEE_ONLY" ? convenienceFee : round2(discountedTicketAmount + convenienceFee);

  const taxAmount =
    discountedTicketAmount > 0 && taxRate > 0 ? round2(taxableBase * (taxRate / 100)) : 0;

  const taxBreakdown: TaxLineItem[] = [];
  if (taxAmount > 0) {
    const rawLabel = (params.taxLabel || "GST").trim();
    if (rawLabel.toUpperCase().includes("GST")) {
      const halfRate = round2(taxRate / 2);
      const sgst = round2(taxAmount / 2);
      const cgst = round2(taxAmount - sgst);
      taxBreakdown.push({ label: `SGST @ ${halfRate}%`, amount: sgst });
      taxBreakdown.push({ label: `CGST @ ${halfRate}%`, amount: cgst });
    } else {
      taxBreakdown.push({ label: `${rawLabel} @ ${taxRate}%`, amount: taxAmount });
    }
  }

  const totalAmount = round2(discountedTicketAmount + convenienceFee + taxAmount);

  return {
    baseAmount,
    discountAmount,
    couponCode,
    discountedTicketAmount,
    convenienceFee,
    taxAmount,
    taxBreakdown,
    totalAmount,
  };
}
