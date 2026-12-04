import { createHash, timingSafeEqual } from 'node:crypto';
import { features } from '../config/features.js';
import { providerJson } from './http.js';
import { assert } from './errors.js';

export const sslOrigin = (mode) =>
  mode === 'sslcommerz_live'
    ? 'https://securepay.sslcommerz.com'
    : 'https://sandbox.sslcommerz.com';
export function taka(amount) {
  return (amount / 100).toFixed(2);
}
export function moneyPaisa(value) {
  const text = String(value);
  assert(/^\d{1,8}(?:\.\d{1,2})?$/.test(text), 400, 'Invalid provider payment amount.');
  const [whole, fraction = ''] = text.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}
export function verifyProviderSignature(body, password) {
  if (!/^[a-f0-9]{32}$/i.test(body.verify_sign || '') || typeof body.verify_key !== 'string')
    return false;
  const names = body.verify_key.split(',');
  if (
    !names.length ||
    names.length > 100 ||
    new Set(names).size !== names.length ||
    names.some(
      (name) =>
        !/^[_a-zA-Z0-9]+$/.test(name) ||
        [
          'verify_sign',
          'verify_key',
          'store_passwd',
          '__proto__',
          'constructor',
          'prototype',
        ].includes(name),
    )
  )
    return false;
  const values = {};
  for (const name of names) {
    if (typeof body[name] !== 'string') return false;
    values[name] = body[name];
  }
  values.store_passwd = createHash('md5').update(password).digest('hex');
  const joined = Object.keys(values)
    .sort()
    .map((name) => name + '=' + values[name])
    .join('&');
  const expected = createHash('md5').update(joined).digest();
  return timingSafeEqual(expected, Buffer.from(body.verify_sign, 'hex'));
}
export async function initiateProviderPayment(
  order,
  contact,
  { config = features, fetcher = fetch } = {},
) {
  const origin = sslOrigin(order.providerMode);
  const name = order.kind === 'promotion' ? 'Job promotion' : 'Recruiter Pro 30-day pass';
  const base = config.publicApiUrl + '/api/billing/provider/';
  const form = new URLSearchParams({
    store_id: config.sslStoreId,
    store_passwd: config.sslStorePassword,
    total_amount: taka(order.amount),
    currency: 'BDT',
    tran_id: order.transactionId,
    success_url: base + 'success',
    fail_url: base + 'fail',
    cancel_url: base + 'cancel',
    ipn_url: base + 'ipn',
    product_name: name,
    product_category: 'Digital services',
    product_profile: 'non-physical-goods',
    shipping_method: 'NO',
    emi_option: '0',
    cus_name: contact.name,
    cus_email: contact.email,
    cus_add1: contact.address,
    cus_city: contact.city,
    cus_postcode: contact.postcode,
    cus_country: contact.country,
    cus_phone: contact.phone,
  });
  const result = await providerJson(
    origin + '/gwprocess/v4/api.php',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    },
    fetcher,
  );
  assert(
    result.status === 'SUCCESS' &&
      typeof result.sessionkey === 'string' &&
      typeof result.GatewayPageURL === 'string',
    502,
    'The payment provider could not start checkout. Please retry.',
  );
  const checkout = new URL(result.GatewayPageURL);
  assert(
    checkout.protocol === 'https:' &&
      (checkout.hostname === 'sslcommerz.com' || checkout.hostname.endsWith('.sslcommerz.com')),
    502,
    'The provider returned an unsupported checkout URL.',
  );
  return { sessionKey: result.sessionkey, checkoutUrl: checkout.href };
}
export async function validateProviderPayment(
  order,
  validationId,
  { config = features, fetcher = fetch } = {},
) {
  assert(
    typeof validationId === 'string' && validationId.length > 0 && validationId.length <= 100,
    400,
    'A valid payment reference is required.',
  );
  assert(
    order.providerStoreId === config.sslStoreId,
    503,
    'This order uses a different merchant configuration. Contact the administrator.',
  );
  const query = new URLSearchParams({
    val_id: validationId,
    store_id: config.sslStoreId,
    store_passwd: config.sslStorePassword,
    format: 'json',
  });
  const result = await providerJson(
    sslOrigin(order.providerMode) + '/validator/api/validationserverAPI.php?' + query,
    {},
    fetcher,
  );
  assert(
    ['VALID', 'VALIDATED'].includes(result.status),
    409,
    'The provider has not confirmed a successful payment.',
  );
  assert(
    result.tran_id === order.transactionId &&
      result.currency === 'BDT' &&
      moneyPaisa(result.amount) === order.amount,
    409,
    'Payment details do not match this order.',
  );
  if (result.currency_type)
    assert(result.currency_type === 'BDT', 409, 'Provider currency details do not match.');
  if (result.currency_amount !== undefined && result.currency_amount !== '')
    assert(
      moneyPaisa(result.currency_amount) === order.amount,
      409,
      'Provider currency amount does not match.',
    );
  assert(
    ['0', '1'].includes(String(result.risk_level)),
    409,
    'The provider did not return a recognised risk decision.',
  );
  return {
    validationId: String(result.val_id || validationId).slice(0, 100),
    bankReference: String(result.bank_tran_id || '').slice(0, 100),
    riskLevel: Number(result.risk_level),
  };
}
export async function queryProviderOrder(order, { config = features, fetcher = fetch } = {}) {
  assert(
    order.providerStoreId === config.sslStoreId,
    503,
    'This order uses a different merchant configuration.',
  );
  const query = new URLSearchParams({
    tran_id: order.transactionId,
    store_id: config.sslStoreId,
    store_passwd: config.sslStorePassword,
    format: 'json',
  });
  const result = await providerJson(
    sslOrigin(order.providerMode) + '/validator/api/merchantTransIDvalidationAPI.php?' + query,
    {},
    fetcher,
  );
  assert(result.APIConnect === 'DONE', 502, 'The provider could not check this payment.');
  const entries = Array.isArray(result.element) ? result.element : [result];
  const matched = entries.filter((item) => item.tran_id === order.transactionId);
  const success = matched.find(
    (item) => ['VALID', 'VALIDATED'].includes(item.status) && item.val_id,
  );
  if (success) return { status: 'success', validationId: success.val_id };
  if (
    matched.length &&
    matched.every((item) => ['FAILED', 'CANCELLED', 'EXPIRED'].includes(item.status))
  )
    return { status: matched.some((item) => item.status === 'FAILED') ? 'failed' : 'cancelled' };
  return { status: 'pending' };
}
