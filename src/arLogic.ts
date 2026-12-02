export interface GatewayConfig {
  baseUrl: string;
  mode: 'live' | 'test';
  apiKey: string;
  liveApiKey: string;
  testApiKey: string;
  upiId: string;
  providerName: string;
  pollIntervalMs: number;
  enabled: boolean;
  testResult: string;
}

export interface WalletLimits {
  minDeposit: number;
  maxDeposit: number;
  minWithdraw: number;
  maxWithdraw: number;
  referralBonus: number;
}

export const DEFAULT_GATEWAY_API_KEY = 'FAM_b7f55c3cd04cc407c1b09552b9a5c1a9ef40a8c71a83a6b7';
export const DEFAULT_GATEWAY_UPI_ID = '9932624394@fam';
export const DEFAULT_GATEWAY_BASE_URL = 'https://gateway.anujbots.in';

export function isTruthySetting(val: unknown): boolean {
  if (val === true || val === 1) return true;
  if (typeof val === 'string') {
    const low = val.trim().toLowerCase();
    return low === 'true' || low === 'yes' || low === '1' || low === 'on';
  }
  return false;
}

export function isFalsySetting(val: unknown): boolean {
  if (val === false || val === 0) return true;
  if (typeof val === 'string') {
    const low = val.trim().toLowerCase();
    return low === 'false' || low === 'no' || low === '0' || low === 'off';
  }
  return false;
}

export function parsePositiveNum(val: unknown, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : fallback;
}

export function parseNonNegNum(val: unknown, fallback: number): number {
  if (val === '' || val === null || val === undefined) return fallback;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : fallback;
}

export function pickNonEmpty(...vals: unknown[]): string {
  for (const v of vals) {
    if (v === null || v === undefined) continue;
    const s = String(v).trim();
    if (s !== '' && s !== 'null' && s !== 'undefined') return s;
  }
  return '';
}

export function isInvalidApiKeyMessage(msg: unknown): boolean {
  const s = String(msg || '').trim().toLowerCase();
  return s.includes('invalid api_key') || s.includes('invalid api key') || s.includes('invalid_api_key');
}

export function getGatewayConfig(settings: Record<string, any> | null | undefined): GatewayConfig {
  const d = settings && typeof settings === 'object' ? settings : {};
  const nested =
    (d.gateway_config && typeof d.gateway_config === 'object' ? d.gateway_config : null) ||
    (d.payment_gateway && typeof d.payment_gateway === 'object' ? d.payment_gateway : null) ||
    (d.payment_settings && typeof d.payment_settings === 'object' ? d.payment_settings : null) ||
    {};

  const rawMode = pickNonEmpty(
    d.gateway_mode,
    d.payment_mode,
    nested.mode,
    isTruthySetting(d.gateway_test_mode ?? d.test_mode ?? nested.test_mode) ? 'test' : 'live'
  ).toLowerCase();
  const mode: 'live' | 'test' = rawMode === 'test' || rawMode === 'sandbox' ? 'test' : 'live';

  const liveApiKey =
    pickNonEmpty(
      d.gateway_api_key,
      d.gram_api_key,
      d.auto_pay_api_key,
      d.payment_api_key,
      d.api_key,
      d.upi_api_key,
      nested.live_api_key,
      nested.api_key
    ) || DEFAULT_GATEWAY_API_KEY;

  const testApiKey = pickNonEmpty(
    d.gateway_test_key,
    d.test_api_key,
    d.sandbox_api_key,
    nested.test_api_key
  );

  const apiKey = mode === 'test' && testApiKey ? testApiKey : liveApiKey;
  const baseUrl =
    pickNonEmpty(
      d.gateway_base_url,
      d.gateway_url,
      d.payment_gateway_url,
      nested.base_url
    ).replace(/\/+$/, '') || DEFAULT_GATEWAY_BASE_URL;

  const upiId =
    pickNonEmpty(
      d.gateway_upi_id,
      d.merchant_upi_id,
      d.upi_id,
      d.primary_upi,
      d.paytm_upi,
      d.gpay_upi,
      d.phonepe_upi,
      nested.upi_id
    ) || DEFAULT_GATEWAY_UPI_ID;

  const providerName =
    pickNonEmpty(d.gateway_provider_name, d.payment_provider_name, nested.provider_name) ||
    'Auto Payment Gateway';

  const rawPoll = parseInt(
    pickNonEmpty(d.gateway_poll_ms, d.payment_poll_ms, nested.poll_ms, nested.poll_interval_ms) || '2000',
    10
  );
  const pollIntervalMs = Number.isFinite(rawPoll) ? Math.min(10000, Math.max(1500, rawPoll)) : 2000;

  const enabled = !(
    isFalsySetting(d.auto_pay_enabled) ||
    isFalsySetting(d.gateway_enabled) ||
    isFalsySetting(d.payment_enabled) ||
    isFalsySetting(d.deposit_enabled) ||
    isFalsySetting(nested.enabled)
  );

  const rawTestResult = pickNonEmpty(d.gateway_test_result, d.test_result, nested.test_result).toLowerCase();
  const testResult = mode === 'test' && (rawTestResult === 'paid' || rawTestResult === 'expired') ? rawTestResult : '';

  return {
    baseUrl,
    mode,
    apiKey,
    liveApiKey,
    testApiKey,
    upiId,
    providerName,
    pollIntervalMs,
    enabled,
    testResult,
  };
}

export function getWalletLimits(settings: Record<string, any> | null | undefined): WalletLimits {
  const d = settings && typeof settings === 'object' ? settings : {};
  const minDeposit = Math.max(1, parsePositiveNum(d.min_deposit ?? d.min_deposit_amount ?? d.minimum_deposit, 10));
  const maxDeposit = parseNonNegNum(d.max_deposit ?? d.max_deposit_amount ?? d.maximum_deposit, 50000);
  const minWithdraw = Math.max(1, parsePositiveNum(d.min_withdraw ?? d.min_withdraw_amount ?? d.minimum_withdraw ?? d.min_withdrawal, 100));
  const maxWithdraw = parseNonNegNum(d.max_withdraw ?? d.max_withdraw_amount ?? d.maximum_withdraw ?? d.max_withdrawal, 50000);
  const referralBonus = parseNonNegNum(d.refer_bonus ?? d.referral_bonus ?? d.promo_bonus ?? d.referral_amount ?? d.refer_amount, 5);

  return {
    minDeposit,
    maxDeposit: maxDeposit > 0 && maxDeposit < minDeposit ? minDeposit : maxDeposit,
    minWithdraw,
    maxWithdraw: maxWithdraw > 0 && maxWithdraw < minWithdraw ? minWithdraw : maxWithdraw,
    referralBonus,
  };
}

export function validateDepositAmount(rawAmount: unknown, limits: WalletLimits): { ok: boolean; amount: number; error?: string } {
  const amount = Math.round(Number(rawAmount) * 100) / 100;
  if (!Number.isFinite(amount) || Number.isNaN(amount) || amount <= 0) {
    return { ok: false, amount: 0, error: 'Please enter a valid deposit amount.' };
  }
  if (amount < limits.minDeposit) {
    return { ok: false, amount, error: `Minimum deposit amount is ₹${limits.minDeposit}.` };
  }
  if (limits.maxDeposit > 0 && amount > limits.maxDeposit) {
    return { ok: false, amount, error: `Maximum deposit amount is ₹${limits.maxDeposit}.` };
  }
  return { ok: true, amount };
}

export function validateWithdrawAmount(
  rawAmount: unknown,
  winningBal: number,
  limits: WalletLimits
): { ok: boolean; amount: number; error?: string } {
  const amount = Math.round(Number(rawAmount) * 100) / 100;
  if (!Number.isFinite(amount) || Number.isNaN(amount) || amount <= 0) {
    return { ok: false, amount: 0, error: 'Please enter a valid withdrawal amount.' };
  }
  if (amount < limits.minWithdraw) {
    return { ok: false, amount, error: `Minimum withdrawal amount is ₹${limits.minWithdraw}.` };
  }
  if (limits.maxWithdraw > 0 && amount > limits.maxWithdraw) {
    return { ok: false, amount, error: `Maximum withdrawal amount is ₹${limits.maxWithdraw}.` };
  }
  if (amount > winningBal) {
    return { ok: false, amount, error: 'You cannot withdraw more than your available winning balance.' };
  }
  return { ok: true, amount };
}

export function evaluateReferralRewardEligibility(
  uid: string,
  claim: Record<string, any> | null | undefined,
  userData: Record<string, any> | null | undefined
): { eligible: boolean; referrerUid: string; code: string; reason?: string } {
  if (!uid) return { eligible: false, referrerUid: '', code: '', reason: 'no_user' };
  const c = claim && typeof claim === 'object' ? claim : {};
  const u = userData && typeof userData === 'object' ? userData : {};

  // Legacy already-paid claim (written before status field existed)
  if (c.claimedAt && !c.status) {
    return { eligible: false, referrerUid: '', code: '', reason: 'legacy_already_rewarded' };
  }
  if (c.rewarded === true || c.status === 'rewarded' || u.referralRewarded === true) {
    return { eligible: false, referrerUid: '', code: '', reason: 'already_rewarded' };
  }

  const referrerUid = String(c.referrerUid || u.referredBy || '').trim();
  const code = String(c.code || u.referredPromoCode || '').trim();
  if (!referrerUid || referrerUid === uid) {
    return { eligible: false, referrerUid: '', code: '', reason: 'no_valid_referrer' };
  }

  const hasDeposited =
    c.depositDone === true ||
    u.referralDepositDone === true ||
    (parseFloat(String(u.last_deposit_amount ?? 0)) || 0) > 0;
  if (!hasDeposited) {
    return { eligible: false, referrerUid, code, reason: 'deposit_required' };
  }

  const hasJoinedMatch =
    c.matchJoinedDone === true ||
    u.referralMatchDone === true ||
    (parseInt(String(u.matches_played ?? 0), 10) || 0) > 0;
  if (!hasJoinedMatch) {
    return { eligible: false, referrerUid, code, reason: 'match_join_required' };
  }

  return { eligible: true, referrerUid, code };
}

export function verifyPaymentSecurityCheck(
  currentUid: string,
  orderId: string,
  orderData: Record<string, any> | null | undefined,
  verifiedData: Record<string, any> | null | undefined,
  currentMode: 'live' | 'test'
): { ok: boolean; creditAmount: number; reason?: string } {
  if (!currentUid || !orderId || !orderData || !verifiedData) {
    return { ok: false, creditAmount: 0, reason: 'missing_data' };
  }
  if (String(verifiedData.order_id || '').trim() !== orderId) {
    return { ok: false, creditAmount: 0, reason: 'order_id_mismatch' };
  }
  if (String(verifiedData.status || '').toUpperCase() !== 'PAID') {
    return { ok: false, creditAmount: 0, reason: 'not_paid' };
  }
  if (orderData.userId !== currentUid) {
    return { ok: false, creditAmount: 0, reason: 'owner_mismatch' };
  }
  if (orderData.credited === true || orderData.status === 'CREDITED') {
    return { ok: false, creditAmount: 0, reason: 'already_credited' };
  }
  if (orderData.mode === 'test' && currentMode !== 'test') {
    return { ok: false, creditAmount: 0, reason: 'test_order_in_live_mode' };
  }
  const expectedAmount = Number(orderData.amount);
  const paidAmount = Number(verifiedData.amount);
  if (!Number.isFinite(expectedAmount) || expectedAmount <= 0 || !Number.isFinite(paidAmount) || paidAmount <= 0) {
    return { ok: false, creditAmount: 0, reason: 'invalid_amount' };
  }
  if (paidAmount + 0.01 < expectedAmount || Math.abs(paidAmount - expectedAmount) > 1) {
    return { ok: false, creditAmount: 0, reason: 'amount_mismatch' };
  }
  return { ok: true, creditAmount: Math.round(expectedAmount * 100) / 100 };
}
