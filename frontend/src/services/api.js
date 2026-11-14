const API_BASE_URL = '/api';

/**
 * Helper to get the saved JWT token from localStorage
 */
export const getToken = () => localStorage.getItem('vylo_token');

/**
 * Centralized fetch wrapper handling JWT authentication, JSON headers, and error normalization
 */
async function request(endpoint, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers
  };

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers
    });

    const data = await response.json().catch(() => ({
      success: false,
      message: `Server returned ${response.status} ${response.statusText}`
    }));

    if (!response.ok) {
      const error = new Error(data.message || `Request failed with status ${response.status}`);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  } catch (err) {
    if (err.name === 'TypeError' && err.message.includes('fetch')) {
      const networkError = new Error('Unable to connect to VYLO server. Please ensure the backend server is running on port 5000.');
      networkError.status = 0;
      throw networkError;
    }
    throw err;
  }
}

export const authAPI = {
  // Authentication
  login: (identifier, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password })
    }),

  register: ({ name, email, mobile, password }) =>
    request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, mobile, password })
    }),

  getMe: () =>
    request('/auth/me', {
      method: 'GET'
    }),

  changePassword: (currentPassword, newPassword) =>
    request('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword })
    }),

  // Module 2: Forgot Password & OTP
  requestPasswordResetOTP: (identifier, resetMethod) =>
    request('/auth/forgot-password/request', {
      method: 'POST',
      body: JSON.stringify({ identifier, resetMethod })
    }),

  verifyOTPAndResetPassword: (identifier, otp) =>
    request('/auth/forgot-password/verify', {
      method: 'POST',
      body: JSON.stringify({ identifier, otp })
    }),

  getPasswordResetHistory: () =>
    request('/auth/forgot-password/history', {
      method: 'GET'
    }),

  // Development delivery preview helper (available only in non-production)
  getDevInbox: () =>
    request('/auth/dev-inbox', {
      method: 'GET'
    }).catch(() => ({ success: false, items: [] }))
};
