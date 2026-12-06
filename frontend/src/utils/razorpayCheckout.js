/**
 * UPVANTA Razorpay Checkout Script & Public Key Utility
 * Safely loads official https://checkout.razorpay.com/v1/checkout.js and resolves
 * the public Razorpay Key ID (never exposing or referencing RAZORPAY_KEY_SECRET).
 */

const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

export function resolveRazorpayPublicKey(orderKeyId) {
  return orderKeyId || import.meta.env?.VITE_RAZORPAY_KEY_ID || '';
}

export function ensureRazorpayLoaded() {
  if (typeof window !== 'undefined' && typeof window.Razorpay === 'function') {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(false);
      return;
    }

    const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT_URL}"]`);
    if (existing) {
      if (typeof window.Razorpay === 'function') {
        resolve(true);
        return;
      }
      existing.addEventListener('load', () => resolve(typeof window.Razorpay === 'function'), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      setTimeout(() => resolve(typeof window.Razorpay === 'function'), 4000);
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve(typeof window.Razorpay === 'function');
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}
