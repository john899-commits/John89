import type { Express } from "express";
import { createServer, type Server } from "node:http";
import { Pool } from "pg";
import { getUncachableStripeClient } from "./stripeClient";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function getOrCreateCustomer(userId: string, email: string) {
  const stripe = await getUncachableStripeClient();

  const { rows } = await pool.query(
    "SELECT stripe_customer_id FROM merchant_subscriptions WHERE user_id = $1",
    [userId]
  );

  if (rows[0]?.stripe_customer_id) {
    return rows[0].stripe_customer_id as string;
  }

  const customer = await stripe.customers.create({
    email,
    metadata: { userId },
  });

  await pool.query(
    `INSERT INTO merchant_subscriptions (user_id, stripe_customer_id, status)
     VALUES ($1, $2, 'inactive')
     ON CONFLICT (user_id) DO UPDATE SET stripe_customer_id = $2`,
    [userId, customer.id]
  );

  return customer.id;
}

export async function registerRoutes(app: Express): Promise<Server> {

  app.post("/api/stripe/create-checkout", async (req, res) => {
    try {
      const { userId, email, priceId } = req.body as {
        userId: string;
        email: string;
        priceId: string;
      };

      if (!userId || !email || !priceId) {
        return res.status(400).json({ error: "Missing required fields" });
      }

      const customerId = await getOrCreateCustomer(userId, email);
      const stripe = await getUncachableStripeClient();

      const baseUrl = process.env.REPLIT_DOMAINS
        ? `https://${process.env.REPLIT_DOMAINS.split(",")[0]}`
        : `http://localhost:5000`;

      const session = await stripe.checkout.sessions.create({
        customer: customerId,
        payment_method_types: ["card"],
        line_items: [{ price: priceId, quantity: 1 }],
        mode: "subscription",
        success_url: `${baseUrl}/checkout-success?userId=${userId}`,
        cancel_url: `${baseUrl}/checkout-cancel`,
        metadata: { userId },
      });

      res.json({ url: session.url });
    } catch (err: any) {
      console.error("Checkout error:", err);
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/stripe/subscription-status/:userId", async (req, res) => {
    try {
      const { userId } = req.params;
      const { rows } = await pool.query(
        "SELECT status, stripe_customer_id, stripe_subscription_id FROM merchant_subscriptions WHERE user_id = $1",
        [userId]
      );

      if (!rows[0]) {
        return res.json({ active: false, status: "none" });
      }

      const row = rows[0];
      let status = row.status;

      if (status !== "active" && row.stripe_customer_id) {
        try {
          const stripe = await getUncachableStripeClient();

          if (row.stripe_subscription_id) {
            const sub = await stripe.subscriptions.retrieve(row.stripe_subscription_id);
            if (sub.status === "active") {
              status = "active";
              await pool.query(
                "UPDATE merchant_subscriptions SET status = 'active', updated_at = NOW() WHERE user_id = $1",
                [userId]
              );
            }
          } else {
            const subs = await stripe.subscriptions.list({ customer: row.stripe_customer_id, status: "active", limit: 1 });
            if (subs.data.length > 0) {
              status = "active";
              await pool.query(
                "UPDATE merchant_subscriptions SET stripe_subscription_id = $1, status = 'active', updated_at = NOW() WHERE user_id = $2",
                [subs.data[0].id, userId]
              );
            }
          }
        } catch (_) {}
      }

      res.json({ active: status === "active", status });
    } catch (err: any) {
      console.error("Status check error:", err);
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/stripe/price", async (req, res) => {
    try {
      const stripe = await getUncachableStripeClient();
      const prices = await stripe.prices.list({ active: true, limit: 10, expand: ["data.product"] });

      const merchantPrice = prices.data.find(p =>
        (p.product as any)?.metadata?.type === "merchant_subscription"
      ) ?? prices.data[0];

      if (!merchantPrice) {
        return res.status(404).json({ error: "No active price found" });
      }

      res.json({
        id: merchantPrice.id,
        unit_amount: merchantPrice.unit_amount,
        currency: merchantPrice.currency,
        recurring: merchantPrice.recurring,
        active: merchantPrice.active,
      });
    } catch (err: any) {
      console.error("Price fetch error:", err);
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/checkout-success", (_req, res) => {
    res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>Payment Successful</title>
          <style>
            body { font-family: sans-serif; display: flex; flex-direction: column;
                   align-items: center; justify-content: center; min-height: 100vh;
                   margin: 0; background: #F8F7F4; }
            .card { background: white; border-radius: 24px; padding: 48px 32px;
                    text-align: center; box-shadow: 0 4px 24px rgba(0,0,0,0.08); max-width: 360px; }
            .icon { font-size: 64px; margin-bottom: 16px; }
            h1 { color: #1A1829; font-size: 24px; margin: 0 0 12px; }
            p { color: #6B6880; font-size: 15px; line-height: 1.5; margin: 0 0 24px; }
            .back { color: #FF5C35; font-weight: 600; text-decoration: none; font-size: 15px; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="icon">✅</div>
            <h1>Payment Successful!</h1>
            <p>Your merchant subscription is now active. Return to the Show Up app to start managing your services.</p>
            <p style="font-size:13px; color:#999;">You can close this browser tab.</p>
          </div>
        </body>
      </html>
    `);
  });

  app.get("/checkout-cancel", (_req, res) => {
    res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>Payment Cancelled</title>
          <style>
            body { font-family: sans-serif; display: flex; flex-direction: column;
                   align-items: center; justify-content: center; min-height: 100vh;
                   margin: 0; background: #F8F7F4; }
            .card { background: white; border-radius: 24px; padding: 48px 32px;
                    text-align: center; box-shadow: 0 4px 24px rgba(0,0,0,0.08); max-width: 360px; }
            .icon { font-size: 64px; margin-bottom: 16px; }
            h1 { color: #1A1829; font-size: 24px; margin: 0 0 12px; }
            p { color: #6B6880; font-size: 15px; line-height: 1.5; margin: 0; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="icon">❌</div>
            <h1>Payment Cancelled</h1>
            <p>No charge was made. Return to the Show Up app to try again.</p>
          </div>
        </body>
      </html>
    `);
  });

  const httpServer = createServer(app);
  return httpServer;
}
