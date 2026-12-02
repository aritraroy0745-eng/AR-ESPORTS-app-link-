import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getGatewayConfig,
  getWalletLimits,
  validateDepositAmount,
  validateWithdrawAmount,
  evaluateReferralRewardEligibility,
  verifyPaymentSecurityCheck,
  isInvalidApiKeyMessage,
  DEFAULT_GATEWAY_API_KEY,
  DEFAULT_GATEWAY_UPI_ID,
} from './arLogic';

test('getGatewayConfig reads admin overrides and falls back safely', () => {
  const def = getGatewayConfig(null);
  assert.equal(def.apiKey, DEFAULT_GATEWAY_API_KEY);
  assert.equal(def.upiId, DEFAULT_GATEWAY_UPI_ID);
  assert.equal(def.mode, 'live');
  assert.equal(def.pollIntervalMs, 2000);
  assert.equal(def.enabled, true);

  const adminCustom = getGatewayConfig({
    gateway_api_key: '',
    payment_api_key: 'KOTAK_123',
    gateway_test_key: 'test_999',
    gateway_mode: 'test',
    gateway_upi_id: 'owner@kotak',
    gateway_poll_ms: 4000,
    auto_pay_enabled: true,
    gateway_test_result: 'paid',
  });
  assert.equal(adminCustom.mode, 'test');
  assert.equal(adminCustom.liveApiKey, 'KOTAK_123');
  assert.equal(adminCustom.apiKey, 'test_999');
  assert.equal(adminCustom.upiId, 'owner@kotak');
  assert.equal(adminCustom.pollIntervalMs, 4000);
  assert.equal(adminCustom.testResult, 'paid');

  const nestedPg = getGatewayConfig({
    payment_gateway: {
      api_key: 'FAM_NEW_KEY',
      poll_interval_ms: 2500,
      enabled: false,
    },
  });
  assert.equal(nestedPg.apiKey, 'FAM_NEW_KEY');
  assert.equal(nestedPg.pollIntervalMs, 2500);
  assert.equal(nestedPg.enabled, false);
  assert.equal(isInvalidApiKeyMessage('Invalid api_key'), true);
  assert.equal(isInvalidApiKeyMessage('SUBSCRIPTION_EXPIRED'), false);
});

test('getWalletLimits and deposit/withdraw validation enforce admin min/max', () => {
  const limits = getWalletLimits({
    min_deposit: 25,
    max_deposit: 2000,
    min_withdraw: 150,
    max_withdraw: 5000,
    refer_bonus: 15,
  });
  assert.deepEqual(limits, {
    minDeposit: 25,
    maxDeposit: 2000,
    minWithdraw: 150,
    maxWithdraw: 5000,
    referralBonus: 15,
  });

  assert.equal(validateDepositAmount(20, limits).ok, false);
  assert.equal(validateDepositAmount(2500, limits).ok, false);
  assert.equal(validateDepositAmount(100, limits).ok, true);

  assert.equal(validateWithdrawAmount(100, 1000, limits).ok, false);
  assert.equal(validateWithdrawAmount(6000, 10000, limits).ok, false);
  assert.equal(validateWithdrawAmount(500, 300, limits).ok, false);
  assert.equal(validateWithdrawAmount(300, 500, limits).ok, true);
});

test('evaluateReferralRewardEligibility enforces Login + Deposit + Match Join before rewarding', () => {
  // Registered only -> not eligible
  assert.equal(
    evaluateReferralRewardEligibility('uB', { referrerUid: 'uA', code: 'A1', status: 'pending', depositDone: false, matchJoinedDone: false }, {}).eligible,
    false
  );
  // Registered + Deposited, no match join -> not eligible
  assert.equal(
    evaluateReferralRewardEligibility('uB', { referrerUid: 'uA', code: 'A1', status: 'pending', depositDone: true, matchJoinedDone: false }, { referralDepositDone: true }).eligible,
    false
  );
  // Registered + Match joined (e.g. free match), no deposit -> not eligible
  assert.equal(
    evaluateReferralRewardEligibility('uB', { referrerUid: 'uA', code: 'A1', status: 'pending', depositDone: false, matchJoinedDone: true }, { matches_played: 1 }).eligible,
    false
  );
  // Registered + Deposited + Match joined -> eligible!
  const res = evaluateReferralRewardEligibility(
    'uB',
    { referrerUid: 'uA', code: 'A1', status: 'pending', depositDone: true, matchJoinedDone: true },
    { referralDepositDone: true, referralMatchDone: true }
  );
  assert.equal(res.eligible, true);
  assert.equal(res.referrerUid, 'uA');

  // Already rewarded -> never rewards twice
  assert.equal(
    evaluateReferralRewardEligibility('uB', { referrerUid: 'uA', code: 'A1', status: 'rewarded', rewarded: true, depositDone: true, matchJoinedDone: true }, {}).eligible,
    false
  );
});

test('verifyPaymentSecurityCheck blocks fake/tampered/duplicate/mismatch payments', () => {
  const order = { userId: 'u1', amount: 100, credited: false, status: 'PENDING', mode: 'live' };
  const paid = { order_id: 'ORD1', status: 'PAID', amount: 100 };

  assert.equal(verifyPaymentSecurityCheck('u1', 'ORD1', order, paid, 'live').ok, true);
  assert.equal(verifyPaymentSecurityCheck('u2', 'ORD1', order, paid, 'live').reason, 'owner_mismatch');
  assert.equal(verifyPaymentSecurityCheck('u1', 'ORD1', order, { ...paid, status: 'PENDING' }, 'live').reason, 'not_paid');
  assert.equal(verifyPaymentSecurityCheck('u1', 'ORD1', order, { ...paid, amount: 1 }, 'live').reason, 'amount_mismatch');
  assert.equal(verifyPaymentSecurityCheck('u1', 'ORD1', { ...order, credited: true }, paid, 'live').reason, 'already_credited');
  assert.equal(verifyPaymentSecurityCheck('u1', 'ORD1', { ...order, mode: 'test' }, paid, 'live').reason, 'test_order_in_live_mode');
});
