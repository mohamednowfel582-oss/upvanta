const crypto = require('crypto');

/**
 * Normalize raw IP address safely respecting Express `trust proxy` configuration.
 * Never trusts client-supplied X-Forwarded-For / X-Real-IP headers unless Express `trust proxy` is enabled.
 */
function extractIPAddress(req) {
  const headers = req?.headers || {};
  const trustProxyEnabled = Boolean(req?.app && typeof req.app.get === 'function' && req.app.get('trust proxy'));
  let rawIp = '';

  if (trustProxyEnabled) {
    const forwarded = headers['x-forwarded-for'];
    if (forwarded && typeof forwarded === 'string') {
      rawIp = forwarded.split(',')[0].trim();
    } else if (headers['x-real-ip']) {
      rawIp = String(headers['x-real-ip']).trim();
    } else {
      rawIp = req?.ip || req?.connection?.remoteAddress || req?.socket?.remoteAddress || '127.0.0.1';
    }
  } else {
    rawIp = req?.connection?.remoteAddress || req?.socket?.remoteAddress || req?.ip || '127.0.0.1';
  }

  if (rawIp.startsWith('::ffff:')) {
    rawIp = rawIp.slice(7);
  }
  if (rawIp === '::1') {
    rawIp = '127.0.0.1';
  }

  return rawIp || '127.0.0.1';
}

function isLocalOrPrivateIP(ip) {
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.')) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  return false;
}

/**
 * Parse browser name, version, and Chrome status strictly server-side from User-Agent.
 */
function parseBrowser(ua = '') {
  const str = String(ua || '');

  // Check Edge before Chrome (Edge UAs contain Chrome/)
  const edgeMatch = str.match(/\b(?:Edg|EdgA|EdgiOS|Edge)\/([0-9.]+)/i);
  if (edgeMatch) {
    return {
      browserName: 'Microsoft Edge',
      browserVersion: edgeMatch[1],
      browser: `Microsoft Edge ${edgeMatch[1]}`,
      isChrome: false
    };
  }

  // Check Opera before Chrome (Opera UAs contain Chrome/)
  const operaMatch = str.match(/\b(?:OPR|Opera)\/([0-9.]+)/i);
  if (operaMatch) {
    return {
      browserName: 'Opera',
      browserVersion: operaMatch[1],
      browser: `Opera ${operaMatch[1]}`,
      isChrome: false
    };
  }

  // Check Samsung Internet before Chrome
  const samsungMatch = str.match(/\bSamsungBrowser\/([0-9.]+)/i);
  if (samsungMatch) {
    return {
      browserName: 'Samsung Internet',
      browserVersion: samsungMatch[1],
      browser: `Samsung Internet ${samsungMatch[1]}`,
      isChrome: false
    };
  }

  // Firefox / Firefox on iOS
  const firefoxMatch = str.match(/\b(?:Firefox|FxiOS)\/([0-9.]+)/i);
  if (firefoxMatch) {
    return {
      browserName: 'Mozilla Firefox',
      browserVersion: firefoxMatch[1],
      browser: `Mozilla Firefox ${firefoxMatch[1]}`,
      isChrome: false
    };
  }

  // Google Chrome / Chrome on iOS / HeadlessChrome
  const chromeMatch = str.match(/\b(?:HeadlessChrome|Chrome|CriOS)\/([0-9.]+)/i);
  if (chromeMatch) {
    return {
      browserName: 'Google Chrome',
      browserVersion: chromeMatch[1],
      browser: `Google Chrome ${chromeMatch[1]}`,
      isChrome: true
    };
  }

  // Apple Safari (strictly when not Chrome/Edge/Opera/Firefox)
  const safariVersionMatch = str.match(/\bVersion\/([0-9.]+).*?\bSafari\//i);
  const safariMatch = str.match(/\bSafari\/([0-9.]+)/i);
  if (safariVersionMatch || safariMatch) {
    const ver = (safariVersionMatch && safariVersionMatch[1]) || (safariMatch && safariMatch[1]) || '';
    return {
      browserName: 'Apple Safari',
      browserVersion: ver,
      browser: ver ? `Apple Safari ${ver}` : 'Apple Safari',
      isChrome: false
    };
  }

  // API / CLI clients
  const postmanMatch = str.match(/PostmanRuntime\/([0-9.]+)/i);
  if (postmanMatch || /postman/i.test(str)) {
    const ver = postmanMatch ? postmanMatch[1] : '';
    return {
      browserName: 'Postman',
      browserVersion: ver,
      browser: ver ? `Postman ${ver}` : 'Postman',
      isChrome: false
    };
  }

  const curlMatch = str.match(/curl\/([0-9.]+)/i);
  if (curlMatch) {
    return {
      browserName: 'cURL',
      browserVersion: curlMatch[1],
      browser: `cURL ${curlMatch[1]}`,
      isChrome: false
    };
  }

  return {
    browserName: 'Unknown Browser',
    browserVersion: '',
    browser: 'Unknown Browser',
    isChrome: false
  };
}

/**
 * Parse Operating System name and version strictly server-side from User-Agent.
 */
function parseOS(ua = '') {
  const str = String(ua || '');

  // Windows
  const winMatch = str.match(/Windows NT ([0-9.]+)/i);
  if (winMatch) {
    const ntMap = {
      '10.0': '10/11',
      '6.3': '8.1',
      '6.2': '8',
      '6.1': '7'
    };
    const friendly = ntMap[winMatch[1]] || winMatch[1];
    return {
      osName: 'Windows',
      osVersion: friendly,
      os: `Windows ${friendly}`
    };
  }

  // Android (check before Linux because Android UAs contain Linux)
  const androidMatch = str.match(/Android\s*([0-9.]+)?/i);
  if (androidMatch) {
    const ver = androidMatch[1] || '';
    return {
      osName: 'Android',
      osVersion: ver,
      os: ver ? `Android ${ver}` : 'Android'
    };
  }

  // iPadOS / iOS (check before macOS because iOS UAs say "like Mac OS X")
  const iosMatch = str.match(/(?:iPhone|iPad|iPod).*?\bOS\s+([0-9_]+)/i);
  if (iosMatch) {
    const ver = iosMatch[1].replace(/_/g, '.');
    const isIpad = /iPad/i.test(str);
    const osName = isIpad ? 'iPadOS' : 'iOS';
    return {
      osName,
      osVersion: ver,
      os: `${osName} ${ver}`
    };
  }

  // macOS
  const macMatch = str.match(/Mac OS X\s*([0-9_]+)?/i);
  if (macMatch) {
    const ver = macMatch[1] ? macMatch[1].replace(/_/g, '.') : '';
    return {
      osName: 'macOS',
      osVersion: ver,
      os: ver ? `macOS ${ver}` : 'macOS'
    };
  }

  // ChromeOS
  const crosMatch = str.match(/CrOS\s+\S+\s+([0-9.]+)/i);
  if (crosMatch || /\bCrOS\b/i.test(str)) {
    const ver = crosMatch ? crosMatch[1] : '';
    return {
      osName: 'ChromeOS',
      osVersion: ver,
      os: ver ? `ChromeOS ${ver}` : 'ChromeOS'
    };
  }

  // Linux
  if (/Linux/i.test(str)) {
    return {
      osName: 'Linux',
      osVersion: '',
      os: 'Linux'
    };
  }

  return {
    osName: 'Unknown OS',
    osVersion: '',
    os: 'Unknown OS'
  };
}

function parseDeviceModel(ua = '') {
  const str = String(ua || '');
  if (!str) return '';

  const appleMatch = str.match(/\b(iPhone|iPad|iPod|Macintosh)\b/i);
  if (appleMatch) return appleMatch[1];

  // Android device model token inside parentheses e.g. "(Linux; Android 14; Pixel 8 Build/...)"
  const androidModel = str.match(/Android[^;)]*;\s*([^;)]+?)(?:\s+Build\/|[;)])/i);
  if (androidModel && androidModel[1]) {
    const candidate = androidModel[1].trim();
    if (candidate && !/^K$/i.test(candidate) && !/^wv$/i.test(candidate)) {
      return candidate;
    }
  }

  if (/Windows NT/i.test(str)) return 'Windows PC';
  if (/CrOS/i.test(str)) return 'Chromebook';
  if (/Linux/i.test(str)) return 'Linux PC';
  return '';
}

/**
 * Parse Device Type strictly server-side from User-Agent.
 * Returns one of: Desktop, Mobile, Tablet
 */
function parseDeviceType(ua = '') {
  const str = String(ua || '');

  // Tablet detection: iPad, explicit Tablet/PlayBook/Silk/Kindle, or Android without Mobile token
  if (/ipad|tablet|playbook|silk|kindle/i.test(str)) {
    return 'Tablet';
  }
  if (/android/i.test(str) && !/mobile/i.test(str)) {
    return 'Tablet';
  }

  // Mobile detection
  if (/mobile|iphone|ipod|blackberry|iemobile|opera mini|windows phone/i.test(str)) {
    return 'Mobile';
  }

  return 'Desktop';
}

/**
 * Extract approximate location metadata when provided by trusted proxy/edge headers
 * or classify loopback/private networks safely without fabricating external cities.
 */
function extractApproximateLocation(req, ipAddress) {
  const headers = req?.headers || {};
  const trustProxyEnabled = Boolean(req?.app && typeof req.app.get === 'function' && req.app.get('trust proxy'));

  if (trustProxyEnabled) {
    const city = String(headers['cf-ipcity'] || headers['x-vercel-ip-city'] || headers['x-geo-city'] || '').trim();
    const region = String(headers['x-vercel-ip-country-region'] || headers['x-geo-region'] || '').trim();
    const country = String(headers['cf-ipcountry'] || headers['x-vercel-ip-country'] || headers['x-geo-country'] || '').trim();

    const parts = [city, region, country].filter(Boolean);
    if (parts.length > 0) {
      return {
        city,
        region,
        country,
        label: parts.join(', ')
      };
    }
  }

  if (isLocalOrPrivateIP(ipAddress)) {
    return {
      city: '',
      region: '',
      country: 'Local',
      label: 'Local Network'
    };
  }

  return {
    city: '',
    region: '',
    country: '',
    label: 'Approximate location unavailable'
  };
}

/**
 * Compute deterministic, non-spoofable server-side device fingerprint hash bound to the user
 * using parsed server UA attributes (ignores any frontend-supplied body fields).
 */
function computeDeviceFingerprint(userId, clientInfo) {
  const payload = [
    String(userId || ''),
    clientInfo?.browserName || 'Unknown Browser',
    clientInfo?.osName || 'Unknown OS',
    clientInfo?.deviceType || 'Desktop'
  ].join('|');

  return crypto.createHash('sha256').update(payload).digest('hex');
}

/**
 * Extract full client device, browser, OS, IP, location, and Chrome metadata from HTTP request.
 * Never trusts req.body browser/device/os assertions.
 */
function extractClientInfo(req) {
  const ipAddress = extractIPAddress(req);
  const rawUa = String(req?.headers?.['user-agent'] || '');
  const userAgent = rawUa.slice(0, 500) || 'Unknown';

  const browserInfo = parseBrowser(rawUa);
  const osInfo = parseOS(rawUa);
  const deviceType = parseDeviceType(rawUa);
  const deviceModel = parseDeviceModel(rawUa);
  const location = extractApproximateLocation(req, ipAddress);

  const deviceName = deviceModel
    ? `${browserInfo.browserName} on ${deviceModel} (${osInfo.os})`
    : `${browserInfo.browserName} on ${osInfo.os} (${deviceType})`;

  return {
    ipAddress,
    userAgent,
    browserName: browserInfo.browserName,
    browserVersion: browserInfo.browserVersion,
    browser: browserInfo.browser,
    isChrome: browserInfo.isChrome,
    osName: osInfo.osName,
    osVersion: osInfo.osVersion,
    os: osInfo.os,
    deviceType,
    deviceModel,
    device: deviceType, // backward-compatible alias used by Module 2
    deviceName,
    location
  };
}

module.exports = {
  extractClientInfo,
  computeDeviceFingerprint,
  parseBrowser,
  parseOS,
  parseDeviceType,
  parseDeviceModel
};
