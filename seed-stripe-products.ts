import { getUncachableStripeClient } from "./stripeClient";

async function seedProducts() {
  const stripe = await getUncachableStripeClient();

  const existing = await stripe.products.search({
    query: "name:'Show Up Merchant Plan'",
  });

  if (existing.data.length > 0) {
    console.log("Product already exists:", existing.data[0].id);
    const prices = await stripe.prices.list({ product: existing.data[0].id, active: true });
    console.log("Existing prices:");
    prices.data.forEach(p => {
      console.log(`  ${p.id}: ${p.unit_amount} ${p.currency} / ${(p.recurring as any)?.interval}`);
    });
    return;
  }

  console.log("Creating Show Up Merchant Plan product...");
  const product = await stripe.products.create({
    name: "Show Up Merchant Plan",
    description: "List services, accept bookings, manage customers — 159 CZK/month.",
    metadata: {
      app: "showup",
      type: "merchant_subscription",
    },
  });
  console.log("Product created:", product.id);

  const price = await stripe.prices.create({
    product: product.id,
    unit_amount: 15900,
    currency: "czk",
    recurring: { interval: "month" },
  });
  console.log("Price created:", price.id, "—", price.unit_amount, price.currency, "/", (price.recurring as any)?.interval);

  console.log("\nDone! Add this price ID to your app:");
  console.log("PRICE_ID:", price.id);
}

seedProducts().catch(console.error);
