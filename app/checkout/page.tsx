import { notFound } from "next/navigation";
import { SandboxCheckoutClient } from "@/components/checkout/SandboxCheckoutClient";

export const dynamic = "force-dynamic";

export default function CheckoutPage() {
  if (process.env.NODE_ENV === "production" && process.env.ENABLE_SANDBOX_CHECKOUT !== "true") {
    notFound();
  }

  return <SandboxCheckoutClient />;
}
