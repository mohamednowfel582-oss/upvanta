/**
 * Utility to extract client IP address, browser, and device from HTTP request
 */
function extractClientInfo(req) {
  // IP address
  const forwarded = req.headers['x-forwarded-for'];
  const ipAddress = forwarded
    ? forwarded.split(',')[0].trim()
    : req.ip || req.connection?.remoteAddress || '127.0.0.1';

  // User-Agent
  const ua = req.headers['user-agent'] || 'Unknown';

  // Browser detection
  let browser = 'Unknown Browser';
  if (/edg/i.test(ua)) {
    browser = 'Microsoft Edge';
  } else if (/chrome|crios/i.test(ua) && !/opr|opera/i.test(ua)) {
    browser = 'Google Chrome';
  } else if (/firefox|fxios/i.test(ua)) {
    browser = 'Mozilla Firefox';
  } else if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) {
    browser = 'Apple Safari';
  } else if (/opera|opr/i.test(ua)) {
    browser = 'Opera';
  } else if (/postman/i.test(ua)) {
    browser = 'Postman';
  } else if (/curl/i.test(ua)) {
    browser = 'cURL';
  }

  // Device detection
  let device = 'Desktop';
  if (/mobile/i.test(ua)) {
    device = 'Mobile';
  } else if (/tablet|ipad/i.test(ua)) {
    device = 'Tablet';
  }

  return {
    ipAddress,
    browser,
    device
  };
}

module.exports = { extractClientInfo };
