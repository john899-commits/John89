import { Pool } from "pg";
import { getStripeSync, getUncachableStripeClient } from "./stripeClient";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export class WebhookHandlers {
  static async processWebhook(payload: Buffer, signature: string): Promise<void> {
    if (!Buffer.isBuffer(payload)) {
      throw new Error(
        "STRIPE WEBHOOK ERROR: Payload must be a Buffer. " +
        "Ensure webhook route is registered BEFORE app.use(express.json())."
      );
    }

    const sync = await getStripeSync();
    const event = await sync.processWebhook(payload, signature);

    if (!event) return;

    try {
      if (event.type === "checkout.session.completed") {
        const session = event.data.object as any;
        const userId = session.metadata?.userId;
        const customerId = session.customer;
        const subscriptionId = session.subscription;

        if (userId && subscriptionId) {
          await pool.query(
            `UPDATE merchant_subscriptions
             SET stripe_subscription_id = $1, status = 'active', updated_at = NOW()
             WHERE user_id = $2`,
            [subscriptionId, userId]
          );
          console.log(`Subscription activated for user ${userId}: ${subscriptionId}`);
        }
      }

      if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
        const subscription = event.data.object as any;
        const customerId = subscription.customer;
        const status = subscription.status === "active" ? "active" : "inactive";

        await pool.query(
          `UPDATE merchant_subscriptions
           SET status = $1, updated_at = NOW()
           WHERE stripe_customer_id = $2`,
          [status, customerId]
        );
        console.log(`Subscription status updated for customer ${customerId}: ${status}`);
      }
    } catch (err) {
      console.error("Webhook event handler error:", err);
    }
  }
}
