const Razorpay = require('razorpay');
const crypto = require('crypto');
require('dotenv').config();

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

/**
 * Create a Razorpay order for escrow deposit
 */
async function createOrder(amount, caseId, milestoneId) {
  return await razorpay.orders.create({
    amount: Math.round(amount * 100), // paise
    currency: 'INR',
    receipt: `ms_${milestoneId}`,
    notes: { case_id: caseId, milestone_id: milestoneId, type: 'escrow_deposit' }
  });
}

/**
 * Verify Razorpay payment signature
 */
function verifySignature(orderId, paymentId, signature) {
  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return expected === signature;
}

/**
 * Verify webhook signature
 */
function verifyWebhook(body, signature) {
  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(body)
    .digest('hex');
  return expected === signature;
}

/**
 * Release escrow payout to advocate's linked account
 */
async function releasePayout(advocateAccountId, amount) {
  try {
    return await razorpay.payouts.create({
      account_number: process.env.RAZORPAY_ACCOUNT_NUMBER,
      fund_account_id: advocateAccountId,
      amount: Math.round(amount * 100),
      currency: 'INR',
      mode: 'IMPS',
      purpose: 'payout',
      queue_if_low_balance: true
    });
  } catch (err) {
    console.error('Payout failed:', err);
    throw err;
  }
}

module.exports = { razorpay, createOrder, verifySignature, verifyWebhook, releasePayout };
