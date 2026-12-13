const crypto = require('crypto');

/**
 * Cloudinary Media Service for VYLO Public Space
 *
 * Securely manages media uploads for images and videos.
 * Credentials are read strictly from process.env and never exposed in logs or errors.
 */

const PLACEHOLDER_REGEX = /^(your_|replace_|<.*>$)/i;

let customCloudinaryClientForTest = null;
let cachedConfigSignature = '';
let cachedCloudinaryClient = null;

function getCloudinaryConfig() {
  const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = String(process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = String(process.env.CLOUDINARY_API_SECRET || '').trim();

  const isValid = Boolean(
    cloudName &&
    apiKey &&
    apiSecret &&
    !PLACEHOLDER_REGEX.test(cloudName) &&
    !PLACEHOLDER_REGEX.test(apiKey) &&
    !PLACEHOLDER_REGEX.test(apiSecret) &&
    !cloudName.includes('your_')
  );

  return { isValid, cloudName, apiKey, apiSecret };
}

function getCloudinaryClient() {
  if (customCloudinaryClientForTest) {
    return customCloudinaryClientForTest;
  }

  const cfg = getCloudinaryConfig();
  if (!cfg.isValid) {
    return null;
  }

  const sig = `${cfg.cloudName}:${cfg.apiKey}:${cfg.apiSecret}`;
  if (cachedCloudinaryClient && cachedConfigSignature === sig) {
    return cachedCloudinaryClient;
  }

  try {
    const cloudinary = require('cloudinary').v2;
    cloudinary.config({
      cloud_name: cfg.cloudName,
      api_key: cfg.apiKey,
      api_secret: cfg.apiSecret,
      secure: true
    });
    cachedCloudinaryClient = cloudinary;
    cachedConfigSignature = sig;
    return cachedCloudinaryClient;
  } catch (err) {
    console.error('[CLOUDINARY SERVICE] Failed to initialize Cloudinary SDK:', err.message);
    return null;
  }
}

function setCloudinaryClientForTest(client) {
  customCloudinaryClientForTest = client || null;
}

function isCloudinaryConfigured() {
  if (customCloudinaryClientForTest) return true;
  return Boolean(getCloudinaryClient());
}

/**
 * Upload an image to Cloudinary
 * @param {string|Buffer} fileSource - File path, base64 data URI, or buffer
 * @param {object} options - Custom folder, tags, transformations
 */
async function uploadImage(fileSource, options = {}) {
  const folder = options.folder || 'vylo/public_space/images';
  const cfg = getCloudinaryConfig();
  const client = getCloudinaryClient();

  if (client) {
    try {
      const result = await client.uploader.upload(fileSource, {
        folder,
        resource_type: 'image',
        allowed_formats: ['jpg', 'png', 'webp', 'gif'],
        max_bytes: 10 * 1024 * 1024,
        ...options
      });

      return {
        success: true,
        url: result.secure_url,
        publicId: result.public_id,
        format: result.format,
        width: result.width,
        height: result.height,
        bytes: result.bytes
      };
    } catch (uploadError) {
      // Sanitize error to prevent secret exposure
      console.error('[CLOUDINARY SERVICE] Image upload failed');
      throw new Error(`Cloudinary upload failed: ${uploadError.message || 'Service unavailable'}`);
    }
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Persistent Cloudinary storage is required in production. Configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.');
  }

  // Safe local/simulated fallback for testing and development environments
  const mockId = `mock_img_${crypto.randomBytes(8).toString('hex')}`;
  return {
    success: true,
    url: `https://res.cloudinary.com/${cfg.cloudName || 'vylo-demo'}/image/upload/v1/${folder}/${mockId}.webp`,
    publicId: `${folder}/${mockId}`,
    format: 'webp',
    width: 1200,
    height: 800,
    bytes: 256000,
    isSimulated: true
  };
}

/**
 * Upload a video to Cloudinary
 * @param {string|Buffer} fileSource - File path or stream
 * @param {object} options - Custom folder, tags
 */
async function uploadVideo(fileSource, options = {}) {
  const folder = options.folder || 'vylo/public_space/videos';
  const cfg = getCloudinaryConfig();
  const client = getCloudinaryClient();

  if (client) {
    try {
      const result = await client.uploader.upload(fileSource, {
        folder,
        resource_type: 'video',
        allowed_formats: ['mp4', 'webm'],
        max_bytes: 100 * 1024 * 1024,
        ...options
      });

      return {
        success: true,
        url: result.secure_url,
        publicId: result.public_id,
        format: result.format,
        duration: result.duration,
        bytes: result.bytes
      };
    } catch (uploadError) {
      console.error('[CLOUDINARY SERVICE] Video upload failed');
      throw new Error(`Cloudinary video upload failed: ${uploadError.message || 'Service unavailable'}`);
    }
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Persistent Cloudinary storage is required in production. Configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.');
  }

  // Safe local/simulated fallback
  const mockId = `mock_vid_${crypto.randomBytes(8).toString('hex')}`;
  return {
    success: true,
    url: `https://res.cloudinary.com/${cfg.cloudName || 'vylo-demo'}/video/upload/v1/${folder}/${mockId}.mp4`,
    publicId: `${folder}/${mockId}`,
    format: 'mp4',
    duration: 32.5,
    bytes: 4500000,
    isSimulated: true
  };
}

let deletedMediaLog = [];
let simulateFailure = false;

/**
 * Extracts Cloudinary public ID from a Cloudinary asset URL
 * Example: https://res.cloudinary.com/vylo/image/upload/v1/vylo/public_space/images/xyz.webp
 * Returns: vylo/public_space/images/xyz
 */
function extractCloudinaryPublicId(url) {
  if (!url || typeof url !== 'string') return null;
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    return url;
  }
  try {
    const parts = url.split('/upload/');
    if (parts.length > 1) {
      let pathAfterUpload = parts[1];
      // Strip version prefix like v12345/ or v1/ if present
      pathAfterUpload = pathAfterUpload.replace(/^v\d+\//, '');
      // Strip file extension
      const lastDot = pathAfterUpload.lastIndexOf('.');
      if (lastDot > -1) {
        pathAfterUpload = pathAfterUpload.substring(0, lastDot);
      }
      return pathAfterUpload;
    }
  } catch (_) {}
  return null;
}

/**
 * Delete media resource from Cloudinary
 */
async function deleteMedia(publicId, resourceType = 'image') {
  if (!publicId) return { success: false };

  if (simulateFailure) {
    throw new Error('Simulated Cloudinary API connection timeout');
  }

  deletedMediaLog.push({ publicId, resourceType, deletedAt: new Date() });

  const client = getCloudinaryClient();
  if (client) {
    try {
      const result = await client.uploader.destroy(publicId, {
        resource_type: resourceType
      });
      return { success: result.result === 'ok' };
    } catch (delError) {
      console.error('[CLOUDINARY SERVICE] Delete media failed');
      return { success: false, error: delError.message };
    }
  }

  return { success: true, isSimulated: true };
}

module.exports = {
  uploadImage,
  uploadVideo,
  deleteMedia,
  extractCloudinaryPublicId,
  setCloudinaryClientForTest,
  getDeletedMediaLog: () => [...deletedMediaLog],
  clearDeletedMediaLog: () => { deletedMediaLog = []; },
  setSimulateFailure: (val) => { simulateFailure = Boolean(val); },
  isConfigured: isCloudinaryConfigured
};
