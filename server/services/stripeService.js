const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const db = require('../config/database');

/**
 * Stripe webhook handler
 * Handles subscription lifecycle events
 */
async function handleWebhook(req, res) {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Handle the event
  switch (event.type) {
    case 'checkout.session.completed':
      await handleCheckoutCompleted(event.data.object);
      break;

    case 'customer.subscription.created':
      await handleSubscriptionCreated(event.data.object);
      break;

    case 'customer.subscription.updated':
      await handleSubscriptionUpdated(event.data.object);
      break;

    case 'customer.subscription.deleted':
      await handleSubscriptionDeleted(event.data.object);
      break;

    case 'invoice.payment_succeeded':
      await handlePaymentSucceeded(event.data.object);
      break;

    case 'invoice.payment_failed':
      await handlePaymentFailed(event.data.object);
      break;

    default:
      console.log(`Unhandled event type: ${event.type}`);
  }

  res.json({ received: true });
}

/**
 * Create Stripe checkout session
 */
async function createCheckoutSession(userId, planId) {
  // Get plan details
  const planResult = await db.query('SELECT * FROM plans WHERE id = $1', [planId]);
  if (planResult.rows.length === 0) {
    throw new Error('Plan not found');
  }

  const plan = planResult.rows[0];

  // Get user details
  const userResult = await db.query('SELECT email FROM users WHERE id = $1', [userId]);
  const user = userResult.rows[0];

  // Create checkout session
  const session = await stripe.checkout.sessions.create({
    customer_email: user.email,
    payment_method_types: ['card'],
    line_items: [
      {
        price: plan.stripe_price_id,
        quantity: 1,
      },
    ],
    mode: 'subscription',
    success_url: `${process.env.FRONTEND_URL}/dashboard?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.FRONTEND_URL}/dashboard/subscribe`,
    metadata: {
      user_id: userId,
      plan_id: planId,
    },
  });

  return session;
}

/**
 * Handle successful checkout
 */
async function handleCheckoutCompleted(session) {
  const userId = parseInt(session.metadata.user_id);
  const planId = parseInt(session.metadata.plan_id);

  // Get plan details
  const planResult = await db.query('SELECT * FROM plans WHERE id = $1', [planId]);
  const plan = planResult.rows[0];

  // Create subscription
  const billingStart = new Date();
  const billingEnd = new Date();
  billingEnd.setDate(billingEnd.getDate() + 30);

  await db.query(
    `INSERT INTO subscriptions 
     (user_id, plan_id, status, tokens_limit, tokens_used, billing_cycle_start, billing_cycle_end, stripe_subscription_id)
     VALUES ($1, $2, 'active', $3, 0, $4, $5, $6)`,
    [userId, planId, plan.tokens_per_month, billingStart, billingEnd, session.subscription]
  );

  console.log(`Subscription created for user ${userId}, plan ${planId}`);
}

/**
 * Handle subscription created
 */
async function handleSubscriptionCreated(subscription) {
  console.log('Subscription created:', subscription.id);
}

/**
 * Handle subscription updated
 */
async function handleSubscriptionUpdated(subscription) {
  await db.query(
    `UPDATE subscriptions 
     SET status = $1, updated_at = NOW()
     WHERE stripe_subscription_id = $2`,
    [subscription.status, subscription.id]
  );

  console.log('Subscription updated:', subscription.id);
}

/**
 * Handle subscription deleted/cancelled
 */
async function handleSubscriptionDeleted(subscription) {
  await db.query(
    `UPDATE subscriptions 
     SET status = 'cancelled', updated_at = NOW()
     WHERE stripe_subscription_id = $1`,
    [subscription.id]
  );

  console.log('Subscription cancelled:', subscription.id);
}

/**
 * Handle successful payment
 */
async function handlePaymentSucceeded(invoice) {
  // Reset token usage for new billing cycle
  if (invoice.billing_reason === 'subscription_cycle') {
    await db.query(
      `UPDATE subscriptions 
       SET tokens_used = 0, 
           billing_cycle_start = NOW(),
           billing_cycle_end = NOW() + INTERVAL '30 days',
           updated_at = NOW()
       WHERE stripe_subscription_id = $1`,
      [invoice.subscription]
    );

    console.log('Billing cycle reset for subscription:', invoice.subscription);
  }
}

/**
 * Handle failed payment
 */
async function handlePaymentFailed(invoice) {
  await db.query(
    `UPDATE subscriptions 
     SET status = 'past_due', updated_at = NOW()
     WHERE stripe_subscription_id = $1`,
    [invoice.subscription]
  );

  console.log('Payment failed for subscription:', invoice.subscription);
  // TODO: Send email notification to user
}

/**
 * Cancel subscription
 */
async function cancelSubscription(userId) {
  const result = await db.query(
    `SELECT stripe_subscription_id FROM subscriptions 
     WHERE user_id = $1 AND status = 'active'
     LIMIT 1`,
    [userId]
  );

  if (result.rows.length === 0) {
    throw new Error('No active subscription found');
  }

  const stripeSubId = result.rows[0].stripe_subscription_id;

  if (stripeSubId) {
    await stripe.subscriptions.cancel(stripeSubId);
  }

  await db.query(
    `UPDATE subscriptions 
     SET status = 'cancelled', updated_at = NOW()
     WHERE user_id = $1 AND status = 'active'`,
    [userId]
  );
}

module.exports = {
  handleWebhook,
  createCheckoutSession,
  cancelSubscription,
};
