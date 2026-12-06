/**
 * UPVANTA Google OAuth 2.0 Service
 * Uses Google's official google-auth-library (OAuth2Client) to generate authorization URLs,
 * exchange authorization codes, verify signed Google ID tokens, and manage single-use
 * short-lived callback exchange codes without leaking JWTs in URL query strings.
 */

const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const { getJwtSecret } = require('./securityService');

const ONE_TIME_CODE_TTL_MS = 90 * 1000; // 90 seconds
const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const exchangeCodeStore = new Map();

let customGoogleVerifierForTest = null;

const PLACEHOLDER_REGEX = /^(your_|replace_|<.*>$)/i;

function getGoogleClientId() {
  return String(process.env.GOOGLE_CLIENT_ID || '').trim();
}

function getGoogleClientSecret() {
  return String(process.env.GOOGLE_CLIENT_SECRET || '').trim();
}

function getGoogleCallbackUrl(req) {
  const configured = String(process.env.GOOGLE_CALLBACK_URL || '').trim();
  if (configured && !PLACEHOLDER_REGEX.test(configured)) {
    return configured;
  }
  if (req) {
    const protocol = req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']).split(',')[0].trim() : req.protocol;
    const host = req.get('host');
    if (host) {
      return `${protocol}://${host}/api/auth/google/callback`;
    }
  }
  return 'http://localhost:5000/api/auth/google/callback';
}

function isGoogleOAuthConfigured() {
  const clientId = getGoogleClientId();
  const clientSecret = getGoogleClientSecret();
  if (!clientId || !clientSecret) return false;
  if (PLACEHOLDER_REGEX.test(clientId) || PLACEHOLDER_REGEX.test(clientSecret)) return false;
  return true;
}

function createOAuthClient(callbackUrl) {
  return new OAuth2Client(getGoogleClientId(), getGoogleClientSecret(), callbackUrl);
}

/**
 * Inject custom Google profile/token verifier strictly for automated unit/integration tests
 */
function setGoogleVerifierForTest(verifierFn) {
  customGoogleVerifierForTest = verifierFn || null;
}

function signOAuthState({ frontendOrigin, mode = 'login' }) {
  const payload = {
    nonce: crypto.randomBytes(12).toString('hex'),
    frontendOrigin,
    mode: mode === 'register' ? 'register' : 'login',
    exp: Date.now() + STATE_TTL_MS
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getJwtSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyOAuthState(stateToken) {
  if (!stateToken || typeof stateToken !== 'string' || !stateToken.includes('.')) {
    return null;
  }
  const [encoded, sig] = stateToken.split('.');
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', getJwtSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch (_) {
    return null;
  }
}

function buildAuthorizationUrl({ req, state }) {
  const callbackUrl = getGoogleCallbackUrl(req);
  const client = createOAuthClient(callbackUrl);
  return client.generateAuthUrl({
    access_type: 'online',
    prompt: 'select_account',
    scope: ['openid', 'email', 'profile'],
    state
  });
}

async function verifyGoogleIdToken(idToken) {
  if (!idToken || typeof idToken !== 'string') {
    const err = new Error('Google ID token is required.');
    err.statusCode = 400;
    err.code = 'MISSING_GOOGLE_TOKEN';
    throw err;
  }

  if (customGoogleVerifierForTest) {
    return await customGoogleVerifierForTest(idToken);
  }

  const clientId = getGoogleClientId();
  if (!clientId || clientId.includes('your_')) {
    const err = new Error('Google OAuth client ID is not configured on the server.');
    err.statusCode = 503;
    err.code = 'GOOGLE_OAUTH_NOT_CONFIGURED';
    throw err;
  }

  const client = new OAuth2Client(clientId);
  const ticket = await client.verifyIdToken({
    idToken,
    audience: clientId
  });
  const payload = ticket.getPayload();
  if (!payload) {
    const err = new Error('Unable to extract verified Google profile payload.');
    err.statusCode = 401;
    err.code = 'INVALID_GOOGLE_TOKEN';
    throw err;
  }
  return payload;
}

async function exchangeCodeForGoogleProfile({ code, req }) {
  if (!code || typeof code !== 'string') {
    const err = new Error('Authorization code is required.');
    err.statusCode = 400;
    err.code = 'MISSING_AUTH_CODE';
    throw err;
  }

  const callbackUrl = getGoogleCallbackUrl(req);
  const client = createOAuthClient(callbackUrl);
  const { tokens } = await client.getToken(code);

  if (!tokens || !tokens.id_token) {
    const err = new Error('Google did not return a valid identity token.');
    err.statusCode = 401;
    err.code = 'INVALID_GOOGLE_TOKEN';
    throw err;
  }

  return await verifyGoogleIdToken(tokens.id_token);
}

function pruneExpiredExchangeCodes() {
  const now = Date.now();
  for (const [key, entry] of exchangeCodeStore.entries()) {
    if (now > entry.expiresAt) {
      exchangeCodeStore.delete(key);
    }
  }
}

function issueOneTimeExchangeCode(profile, mode = 'login') {
  pruneExpiredExchangeCodes();
  const code = crypto.randomBytes(24).toString('hex');
  exchangeCodeStore.set(code, {
    profile,
    mode,
    expiresAt: Date.now() + ONE_TIME_CODE_TTL_MS
  });
  return code;
}

function consumeOneTimeExchangeCode(code) {
  pruneExpiredExchangeCodes();
  if (!code || !exchangeCodeStore.has(code)) {
    return null;
  }
  const entry = exchangeCodeStore.get(code);
  // Single-use immediate invalidation
  exchangeCodeStore.delete(code);
  if (Date.now() > entry.expiresAt) {
    return null;
  }
  return entry;
}

module.exports = {
  isGoogleOAuthConfigured,
  getGoogleCallbackUrl,
  signOAuthState,
  verifyOAuthState,
  buildAuthorizationUrl,
  verifyGoogleIdToken,
  exchangeCodeForGoogleProfile,
  issueOneTimeExchangeCode,
  consumeOneTimeExchangeCode,
  setGoogleVerifierForTest
};
