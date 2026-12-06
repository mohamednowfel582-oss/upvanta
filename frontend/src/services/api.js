/**
 * API Service for UPVANTA
 * Supports both same-origin monolithic hosting ('/api') and split frontend/backend deployment via VITE_API_BASE_URL.
 */

const API_ORIGIN = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const API_BASE = `${API_ORIGIN}/api`;

export const buildApiUrl = (endpoint) => `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
export const resolveMediaUrl = (url) => {
  if (!url || typeof url !== 'string') return url;
  if (url.startsWith('/') && API_ORIGIN) {
    return `${API_ORIGIN}${url}`;
  }
  return url;
};

const getAuthHeaders = () => {
  const token = localStorage.getItem('vylo_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

async function request(endpoint, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...getAuthHeaders(),
    ...options.headers
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || 'Something went wrong');
    error.status = response.status;
    error.code = data.code;
    error.data = data;

    // Notify AuthContext immediately when an active server session has been revoked or expired
    const isAuthChallengeEndpoint =
      endpoint.startsWith('/auth/login') ||
      endpoint.startsWith('/auth/register') ||
      endpoint.startsWith('/auth/forgot-password') ||
      endpoint.startsWith('/auth/chrome-otp') ||
      endpoint.startsWith('/security/chrome-otp');

    if (
      response.status === 401 &&
      !isAuthChallengeEndpoint &&
      (data.code === 'SESSION_REVOKED' || localStorage.getItem('vylo_token')) &&
      typeof window !== 'undefined'
    ) {
      window.dispatchEvent(
        new CustomEvent('vylo:session-revoked', {
          detail: {
            code: data.code || 'UNAUTHORIZED',
            message: data.message || 'Your session has been revoked or expired. Please sign in again.'
          }
        })
      );
    }

    throw error;
  }

  return data;
}

export const authAPI = {
  // Authentication - supports both login(identifier, password) and login({ identifier, password })
  login: (identifierOrCreds, password) => {
    let payload;
    if (typeof identifierOrCreds === 'object' && identifierOrCreds !== null) {
      payload = {
        identifier: identifierOrCreds.identifier || identifierOrCreds.email || identifierOrCreds.mobile,
        password: identifierOrCreds.password
      };
    } else {
      payload = {
        identifier: identifierOrCreds,
        password
      };
    }
    return request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  register: (userData) => {
    const payload = typeof userData === 'object' ? userData : {};
    return request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  getMe: () => request('/auth/me'),
  getProfile: () => request('/auth/me'),
  getGoogleStatus: () => request('/auth/google/status'),
  exchangeGoogleCode: (code) =>
    request('/auth/google/exchange', {
      method: 'POST',
      body: JSON.stringify({ code })
    }),
  loginWithGoogleToken: (idToken) =>
    request('/auth/google/token', {
      method: 'POST',
      body: JSON.stringify({ idToken })
    }),
  logout: () =>
    request('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({})
    }),

  changePassword: (currentPasswordOrObj, newPassword) => {
    let payload;
    if (typeof currentPasswordOrObj === 'object' && currentPasswordOrObj !== null) {
      payload = {
        currentPassword: currentPasswordOrObj.currentPassword,
        newPassword: currentPasswordOrObj.newPassword || currentPasswordOrObj.confirmPassword
      };
    } else {
      payload = {
        currentPassword: currentPasswordOrObj,
        newPassword
      };
    }
    return request('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  devResetPassword: (identifier, newPassword = 'Password123') =>
    request('/auth/dev-reset-password', {
      method: 'POST',
      body: JSON.stringify({ identifier, newPassword })
    }),

  // Module 2: Forgot Password & OTP
  requestPasswordResetOTP: (identifier, resetMethod = 'EMAIL') => {
    const payload = typeof identifier === 'object' && identifier !== null
      ? {
          identifier: identifier.identifier || identifier.email || identifier.mobile,
          resetMethod: identifier.resetMethod || identifier.channel || 'EMAIL'
        }
      : {
          identifier,
          resetMethod: resetMethod || 'EMAIL'
        };
    return request('/auth/forgot-password/request', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  forgotPasswordRequest: (opts) => authAPI.requestPasswordResetOTP(opts),

  resendPasswordResetOTP: (identifier, resetMethod = 'EMAIL') => {
    const payload = typeof identifier === 'object' && identifier !== null
      ? {
          identifier: identifier.identifier || identifier.email || identifier.mobile,
          resetMethod: identifier.resetMethod || identifier.channel || 'EMAIL'
        }
      : {
          identifier,
          resetMethod: resetMethod || 'EMAIL'
        };
    return request('/auth/forgot-password/resend', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  verifyOTPAndResetPassword: (identifier, otp) => {
    const payload = typeof identifier === 'object' && identifier !== null
      ? {
          identifier: identifier.identifier || identifier.email || identifier.mobile,
          otp: identifier.otp
        }
      : {
          identifier,
          otp
        };
    return request('/auth/forgot-password/verify', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  verifyOTP: (opts) => authAPI.verifyOTPAndResetPassword(opts),

  getPasswordResetHistory: () =>
    request('/auth/forgot-password/history', {
      method: 'GET'
    }).catch(() => ({ success: false, items: [], history: [] })),

  getResetHistory: () => authAPI.getPasswordResetHistory(),

  // Development delivery preview helper (available only in non-production)
  getDevInbox: () =>
    request('/auth/dev-inbox', {
      method: 'GET'
    }).catch(() => ({ success: false, items: [] }))
};

export const publicSpaceAPI = {
  // Quota
  getPostingQuota: () => request('/public-space/quota'),

  // Media Upload & Posts
  uploadPostMedia: ({ dataUri, fileName, mediaType }) =>
    request('/public-space/media/upload', {
      method: 'POST',
      body: JSON.stringify({ dataUri, fileName, mediaType })
    }),

  // Posts
  createPost: (data) =>
    request('/public-space/posts', {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  getPostById: (id) => request(`/public-space/posts/${id}`),

  editPost: (id, data) =>
    request(`/public-space/posts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),

  deletePost: (id) =>
    request(`/public-space/posts/${id}`, {
      method: 'DELETE'
    }),

  toggleSavePost: (id) =>
    request(`/public-space/posts/${id}/save`, {
      method: 'POST'
    }),

  getUserPosts: (userId, page = 1, limit = 10) =>
    request(`/public-space/users/${userId}/posts?page=${page}&limit=${limit}`),

  // Feeds
  getForYouFeed: (opts = {}) => {
    const page = typeof opts === 'object' ? opts.page || 1 : opts || 1;
    const limit = typeof opts === 'object' ? opts.limit || 10 : arguments[1] || 10;
    return request(`/public-space/feed/for-you?page=${page}&limit=${limit}`);
  },

  getFriendsFollowingFeed: (opts = {}) => {
    const page = typeof opts === 'object' ? opts.page || 1 : opts || 1;
    const limit = typeof opts === 'object' ? opts.limit || 10 : arguments[1] || 10;
    return request(`/public-space/feed/friends-following?page=${page}&limit=${limit}`);
  },

  getFeed: (opts) => publicSpaceAPI.getFriendsFollowingFeed(opts),

  getSavedPostsFeed: (opts = {}) => {
    const page = typeof opts === 'object' ? opts.page || 1 : opts || 1;
    const limit = typeof opts === 'object' ? opts.limit || 10 : arguments[1] || 10;
    return request(`/public-space/feed/saved?page=${page}&limit=${limit}`);
  },

  getTrendingFeed: (opts = {}) => {
    const page = typeof opts === 'object' ? opts.page || 1 : opts || 1;
    const limit = typeof opts === 'object' ? opts.limit || 10 : arguments[1] || 10;
    return request(`/public-space/feed/trending?page=${page}&limit=${limit}`);
  },

  getBookmarks: (opts) => publicSpaceAPI.getSavedPostsFeed(opts),

  // Interactions (Likes, Comments, Shares)
  toggleLikePost: (id) =>
    request(`/public-space/posts/${id}/like`, {
      method: 'POST'
    }),

  getComments: (postId) => request(`/public-space/posts/${postId}/comments`),

  addComment: (postId, data) =>
    request(`/public-space/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  deleteComment: (commentId) =>
    request(`/public-space/comments/${commentId}`, {
      method: 'DELETE'
    }),

  sharePost: (id, data) =>
    request(`/public-space/posts/${id}/share`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  // Friendship Operations
  sendFriendRequest: (recipientId) =>
    request(`/public-space/friends/request/${recipientId}`, {
      method: 'POST'
    }),

  acceptFriendRequest: (requestId) =>
    request(`/public-space/friends/accept/${requestId}`, {
      method: 'POST'
    }),

  rejectFriendRequest: (requestId) =>
    request(`/public-space/friends/reject/${requestId}`, {
      method: 'POST'
    }),

  respondFriendRequest: (requestId, action) =>
    action === 'ACCEPT'
      ? publicSpaceAPI.acceptFriendRequest(requestId)
      : publicSpaceAPI.rejectFriendRequest(requestId),

  cancelFriendRequest: (requestId) =>
    request(`/public-space/friends/cancel/${requestId}`, {
      method: 'POST'
    }),

  removeFriend: (friendId) =>
    request(`/public-space/friends/${friendId}`, {
      method: 'DELETE'
    }),

  blockUser: (targetUserId) =>
    request(`/public-space/friends/block/${targetUserId}`, {
      method: 'POST'
    }),

  unblockUser: (targetUserId) =>
    request(`/public-space/friends/unblock/${targetUserId}`, {
      method: 'POST'
    }),

  getFriendsList: () => request('/public-space/friends'),
  getFriends: () => publicSpaceAPI.getFriendsList(),

  getFriendRequests: () => request('/public-space/friends/requests'),
  getPendingFriendRequests: async () => {
    const res = await publicSpaceAPI.getFriendRequests();
    return {
      ...res,
      requests: res.incoming || res.requests || []
    };
  },

  getSentFriendRequests: async () => {
    const res = await publicSpaceAPI.getFriendRequests();
    return {
      ...res,
      count: res.outgoingCount || (res.outgoing ? res.outgoing.length : 0),
      requests: res.outgoing || []
    };
  },
  getBlockedUsers: () => request('/public-space/friends/blocked'),

  // Follow Operations
  toggleFollow: (userId) =>
    request(`/public-space/follow/${userId}`, {
      method: 'POST'
    }),
  followUser: (userId) => publicSpaceAPI.toggleFollow(userId),
  unfollowUser: (userId) => publicSpaceAPI.toggleFollow(userId),

  getFollowers: (userId) => request(`/public-space/followers/${userId}`),
  getFollowing: (userId) => request(`/public-space/following/${userId}`),

  // Notifications
  getNotifications: (opts = {}) => {
    const page = typeof opts === 'object' ? opts.page || 1 : opts || 1;
    const limit = typeof opts === 'object' ? opts.limit || 20 : arguments[1] || 20;
    return request(`/public-space/notifications?page=${page}&limit=${limit}`);
  },

  markNotificationAsRead: (id) =>
    request(`/public-space/notifications/${id}/read`, {
      method: 'PUT'
    }),
  markNotificationRead: (id) => publicSpaceAPI.markNotificationAsRead(id),

  markAllNotificationsAsRead: () =>
    request('/public-space/notifications/read-all', {
      method: 'PUT'
    }),
  markAllNotificationsRead: () => publicSpaceAPI.markAllNotificationsAsRead(),

  getUnreadNotificationCount: () => request('/public-space/notifications/unread-count'),

  // Discovery & Moderation
  getTrendingHashtags: (limit = 10) => request('/public-space/hashtags/trending'),

  getPostsByHashtag: (tag, opts = {}) => {
    const page = typeof opts === 'object' ? opts.page || 1 : opts || 1;
    const limit = typeof opts === 'object' ? opts.limit || 10 : arguments[1] || 10;
    return request(`/public-space/hashtags/${encodeURIComponent(tag)}?page=${page}&limit=${limit}`);
  },
  getHashtagFeed: (tag, opts) => publicSpaceAPI.getPostsByHashtag(tag, opts),

  reportPost: (id, data) =>
    request(`/public-space/posts/${id}/report`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  getModerationReports: () => request('/public-space/moderation/reports')
};

export const subscriptionAPI = {
  // Plans & User Subscription
  getPlans: () => request('/subscriptions/plans'),
  getMySubscription: () => request('/subscriptions/my'),
  getQuota: () => request('/subscriptions/quota'),
  getHistory: () => request('/subscriptions/history'),
  getPaymentWindow: () => request('/subscriptions/payment-window'),
  cancelSubscription: () =>
    request('/subscriptions/cancel', {
      method: 'POST',
      body: JSON.stringify({})
    }),
  downgradeSubscription: (targetPlan) =>
    request('/subscriptions/downgrade', {
      method: 'POST',
      body: JSON.stringify({ targetPlan })
    }),
  toggleAutoRenew: (autoRenew) =>
    request('/subscriptions/auto-renew', {
      method: 'PATCH',
      body: JSON.stringify({ autoRenew })
    }),

  // Application Submissions
  getMyApplications: () => request('/subscriptions/applications'),
  submitApplication: (data) =>
    request('/subscriptions/applications', {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  // Payments & Invoicing
  createPaymentOrder: (planId) =>
    request('/subscriptions/payments/create-order', {
      method: 'POST',
      body: JSON.stringify({ planId })
    }),

  verifyPayment: (paymentData) =>
    request('/subscriptions/payments/verify', {
      method: 'POST',
      body: JSON.stringify(paymentData)
    }),

  recordPaymentFailure: (failureData) =>
    request('/subscriptions/payments/failure', {
      method: 'POST',
      body: JSON.stringify(failureData)
    }),

  getInvoice: (invoiceId) => request(`/subscriptions/payments/invoice/${encodeURIComponent(invoiceId)}`),

  downloadInvoicePDF: async (invoiceId) => {
    const token = localStorage.getItem('vylo_token');
    const url = buildApiUrl(`/subscriptions/payments/invoice/${encodeURIComponent(invoiceId)}/download`);
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      throw new Error(errorData.message || 'Failed to download invoice PDF');
    }
    const blob = await res.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `UPVANTA-Invoice-${invoiceId}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => window.URL.revokeObjectURL(blobUrl), 2000);
    return { success: true };
  }
};

export const resumeAPI = {
  // Resume CRUD
  getResumes: () => request('/resumes'),
  getResumeById: (id) => request(`/resumes/${id}`),
  createResume: (data) =>
    request('/resumes', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateResume: (id, data) =>
    request(`/resumes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  deleteResume: (id) =>
    request(`/resumes/${id}`, {
      method: 'DELETE'
    }),
  setDefaultResume: (id) =>
    request(`/resumes/${id}/default`, {
      method: 'PUT'
    }),
  getResumeHistory: (id) => request(`/resumes/${id}/history`),

  // OTP Verification for Paid PDF Generation
  requestOTP: (id, version) =>
    request(`/resumes/${id}/otp/request`, {
      method: 'POST',
      body: JSON.stringify(version ? { version } : {})
    }),
  verifyOTP: (id, otp) =>
    request(`/resumes/${id}/otp/verify`, {
      method: 'POST',
      body: JSON.stringify({ otp })
    }),

  // ₹50 Razorpay Payment Workflow
  createPaymentOrder: (id, verificationToken, version) =>
    request(`/resumes/${id}/payment/create-order`, {
      method: 'POST',
      body: JSON.stringify({ verificationToken, version })
    }),
  verifyPayment: (id, paymentData) =>
    request(`/resumes/${id}/payment/verify`, {
      method: 'POST',
      body: JSON.stringify(paymentData)
    }),
  recordPaymentFailure: (id, failureData) =>
    request(`/resumes/${id}/payment/fail`, {
      method: 'POST',
      body: JSON.stringify(failureData)
    }),

  // PDF Download (handles binary response and triggers download in browser)
  downloadPDF: async (id, version) => {
    const token = localStorage.getItem('vylo_token');
    const url = buildApiUrl(`/resumes/${id}/download-pdf${version ? `?version=${version}` : ''}`);
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      const err = new Error(errorData.message || 'Failed to download PDF');
      err.status = res.status;
      err.code = errorData.code;
      throw err;
    }

    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition');
    let filename = `Resume_v${version || 1}.pdf`;
    if (disposition && disposition.includes('filename=')) {
      const match = disposition.match(/filename="?([^";]+)"?/);
      if (match && match[1]) filename = match[1];
    }

    const blobUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => window.URL.revokeObjectURL(blobUrl), 2000);
    return { success: true, filename };
  },

  // Payment Transaction & Invoice History
  getPaymentHistory: () => request('/resumes/payments/history'),
  downloadInvoicePDF: async (paymentId, invoiceNumber) => {
    const token = localStorage.getItem('vylo_token');
    const url = buildApiUrl(`/resumes/payments/${encodeURIComponent(paymentId)}/invoice`);
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      throw new Error(errorData.message || 'Failed to download resume invoice PDF');
    }
    const blob = await res.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `UPVANTA-Resume-Invoice-${invoiceNumber || paymentId}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => window.URL.revokeObjectURL(blobUrl), 2000);
    return { success: true };
  }
};

export const languageAPI = {
  getSupportedLanguages: () => request('/languages/supported'),
  getPreference: (browserLang) =>
    request(`/languages/preference${browserLang ? `?browserLang=${encodeURIComponent(browserLang)}` : ''}`),
  updatePreference: (language) =>
    request('/languages/preference', {
      method: 'PUT',
      body: JSON.stringify({ language })
    }),
  requestFrenchOTP: () =>
    request('/languages/french/otp/request', {
      method: 'POST',
      body: JSON.stringify({})
    }),
  verifyFrenchOTP: (otp) =>
    request('/languages/french/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ otp })
    }),
  getHistory: () => request('/languages/history')
};

// Module 6: Login Activity, Chrome OTP, Trusted Devices & Session Security APIs
export const securityAPI = {
  requestChromeOTP: (payload) =>
    request('/security/chrome-otp/request', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  verifyChromeOTP: ({ attemptId, otp }) =>
    request('/security/chrome-otp/verify', {
      method: 'POST',
      body: JSON.stringify({ attemptId, otp })
    }),
  getLoginActivity: ({ limit = 50, status } = {}) => {
    const params = new URLSearchParams();
    if (limit) params.set('limit', String(limit));
    if (status && status !== 'ALL') params.set('status', status);
    const qs = params.toString();
    return request(`/security/login-activity${qs ? `?${qs}` : ''}`);
  },
  getCurrentDevice: () => request('/security/devices/current'),
  getTrustedDevices: (includeRevoked = false) =>
    request(`/security/devices/trusted${includeRevoked ? '?includeRevoked=true' : ''}`),
  revokeTrustedDevice: (deviceId) =>
    request(`/security/devices/trusted/${encodeURIComponent(deviceId)}`, {
      method: 'DELETE'
    }),
  getActiveSessions: () => request('/security/sessions'),
  revokeSession: (sessionId) =>
    request(`/security/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE'
    }),
  logoutAllDevices: () =>
    request('/security/sessions/logout-all', {
      method: 'POST',
      body: JSON.stringify({})
    })
};
