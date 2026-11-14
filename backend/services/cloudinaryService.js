const crypto = require('crypto');

/**
 * Cloudinary Media Service for VYLO Public Space
 *
 * Securely manages media uploads for images and videos.
 * Credentials are read strictly from process.env and never exposed in logs or errors.
 */

const CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME;
const CLOUDINARY_API_KEY = process.env.CLOUDINARY_API_KEY;
const CLOUDINARY_API_SECRET = process.env.CLOUDINARY_API_SECRET;

const isConfigured = Boolean(
  CLOUDINARY_CLOUD_NAME &&
  CLOUDINARY_API_KEY &&
  CLOUDINARY_API_SECRET &&
  !CLOUDINARY_CLOUD_NAME.includes('your_')
);

let cloudinaryClient = null;

if (isConfigured) {
  try {
    const cloudinary = require('cloudinary').v2;
    cloudinary.config({
      cloud_name: CLOUDINARY_CLOUD_NAME,
      api_key: CLOUDINARY_API_KEY,
      api_secret: CLOUDINARY_API_SECRET,
      secure: true
    });
    cloudinaryClient = cloudinary;
  } catch (err) {
    // Graceful fallback if cloudinary npm module is not installed
    cloudinaryClient = null;
  }
}

/**
 * Upload an image to Cloudinary
 * @param {string|Buffer} fileSource - File path, base64 data URI, or buffer
 * @param {object} options - Custom folder, tags, transformations
 */
async function uploadImage(fileSource, options = {}) {
  const folder = options.folder || 'vylo/public_space/images';

  if (cloudinaryClient && isConfigured) {
    try {
      const result = await cloudinaryClient.uploader.upload(fileSource, {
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

  // Safe local/simulated fallback for testing and development environments
  const mockId = `mock_img_${crypto.randomBytes(8).toString('hex')}`;
  return {
    success: true,
    url: `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME || 'vylo-demo'}/image/upload/v1/${folder}/${mockId}.webp`,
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

  if (cloudinaryClient && isConfigured) {
    try {
      const result = await cloudinaryClient.uploader.upload(fileSource, {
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

  // Safe local/simulated fallback
  const mockId = `mock_vid_${crypto.randomBytes(8).toString('hex')}`;
  return {
    success: true,
    url: `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME || 'vylo-demo'}/video/upload/v1/${folder}/${mockId}.mp4`,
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

  if (cloudinaryClient && isConfigured) {
    try {
      const result = await cloudinaryClient.uploader.destroy(publicId, {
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
  getDeletedMediaLog: () => [...deletedMediaLog],
  clearDeletedMediaLog: () => { deletedMediaLog = []; },
  setSimulateFailure: (val) => { simulateFailure = Boolean(val); },
  isConfigured: () => isConfigured
};
