const path = require('path');

const MAX_IMAGES_PER_POST = 4;
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const MAX_VIDEOS_PER_POST = 1;
const MAX_VIDEO_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB
const ALLOWED_VIDEO_EXTENSIONS = ['.mp4', '.webm'];
const ALLOWED_VIDEO_MIMES = ['video/mp4', 'video/webm'];

/**
 * Validates a single image file descriptor or URL metadata
 */
function validateImage(file) {
  if (!file) return { isValid: false, message: 'Image file is missing.' };

  // Size check
  if (file.size && file.size > MAX_IMAGE_SIZE_BYTES) {
    const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
    return {
      isValid: false,
      message: `Image exceeds maximum allowed size of 10 MB (received ${sizeMB} MB).`
    };
  }

  // MIME check
  if (file.mimetype && !ALLOWED_IMAGE_MIMES.includes(file.mimetype.toLowerCase())) {
    return {
      isValid: false,
      message: `Unsupported image format (${file.mimetype}). Supported formats: JPG, PNG, WEBP, GIF.`
    };
  }

  // Extension check (if originalname or url provided)
  const filename = file.originalname || file.name || file.url || '';
  if (filename) {
    const ext = path.extname(filename.split('?')[0]).toLowerCase();
    if (ext && !ALLOWED_IMAGE_EXTENSIONS.includes(ext)) {
      return {
        isValid: false,
        message: `Unsupported image file extension (${ext}). Supported formats: JPG, PNG, WEBP, GIF.`
      };
    }
  }

  return { isValid: true };
}

/**
 * Validates a single video file descriptor or URL metadata
 */
function validateVideo(file) {
  if (!file) return { isValid: false, message: 'Video file is missing.' };

  // Size check
  if (file.size && file.size > MAX_VIDEO_SIZE_BYTES) {
    const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
    return {
      isValid: false,
      message: `Video exceeds maximum allowed size of 100 MB (received ${sizeMB} MB).`
    };
  }

  // MIME check
  if (file.mimetype && !ALLOWED_VIDEO_MIMES.includes(file.mimetype.toLowerCase())) {
    return {
      isValid: false,
      message: `Unsupported video format (${file.mimetype}). Supported formats: MP4 and WEBM.`
    };
  }

  // Extension check
  const filename = file.originalname || file.name || file.url || '';
  if (filename) {
    const ext = path.extname(filename.split('?')[0]).toLowerCase();
    if (ext && !ALLOWED_VIDEO_EXTENSIONS.includes(ext)) {
      return {
        isValid: false,
        message: `Unsupported video file extension (${ext}). Supported formats: MP4 and WEBM.`
      };
    }
  }

  return { isValid: true };
}

/**
 * Express middleware to validate media attachments on post creation or update
 */
const validatePostMedia = (req, res, next) => {
  const { mediaType, mediaUrls, mediaFiles } = req.body;
  const files = req.files || mediaFiles || [];

  if (!mediaType || mediaType === 'NONE') {
    return next();
  }

  // 1. IMAGE Validation
  if (mediaType === 'IMAGE') {
    const imageCount = (files && files.length) || (mediaUrls && mediaUrls.length) || 0;

    if (imageCount > MAX_IMAGES_PER_POST) {
      return res.status(400).json({
        success: false,
        message: `Posts can contain a maximum of ${MAX_IMAGES_PER_POST} images (received ${imageCount}).`
      });
    }

    // Validate files if present
    if (Array.isArray(files) && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        const check = validateImage(files[i]);
        if (!check.isValid) {
          return res.status(400).json({
            success: false,
            message: `Image ${i + 1} validation failed: ${check.message}`
          });
        }
      }
    }

    // Validate URLs if present
    if (Array.isArray(mediaUrls) && mediaUrls.length > 0) {
      for (let i = 0; i < mediaUrls.length; i++) {
        const check = validateImage({ url: mediaUrls[i] });
        if (!check.isValid) {
          return res.status(400).json({
            success: false,
            message: `Image URL ${i + 1} validation failed: ${check.message}`
          });
        }
      }
    }
  }

  // 2. VIDEO Validation
  else if (mediaType === 'VIDEO') {
    const videoCount = (files && files.length) || (mediaUrls && mediaUrls.length) || 0;

    if (videoCount > MAX_VIDEOS_PER_POST) {
      return res.status(400).json({
        success: false,
        message: `Posts can contain a maximum of ${MAX_VIDEOS_PER_POST} video.`
      });
    }

    if (Array.isArray(files) && files.length > 0) {
      const check = validateVideo(files[0]);
      if (!check.isValid) {
        return res.status(400).json({
          success: false,
          message: `Video validation failed: ${check.message}`
        });
      }
    }

    if (Array.isArray(mediaUrls) && mediaUrls.length > 0) {
      const check = validateVideo({ url: mediaUrls[0] });
      if (!check.isValid) {
        return res.status(400).json({
          success: false,
          message: `Video URL validation failed: ${check.message}`
        });
      }
    }
  }

  next();
};

module.exports = {
  validatePostMedia,
  validateImage,
  validateVideo,
  MAX_IMAGES_PER_POST,
  MAX_IMAGE_SIZE_BYTES,
  MAX_VIDEOS_PER_POST,
  MAX_VIDEO_SIZE_BYTES,
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_MIMES,
  ALLOWED_VIDEO_EXTENSIONS,
  ALLOWED_VIDEO_MIMES
};
