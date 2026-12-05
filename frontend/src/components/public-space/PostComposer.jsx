import React, { useState, useRef } from 'react';
import { Image, Video, Globe, Users, Lock, Send, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { publicSpaceAPI } from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';

export const PostComposer = ({ user, quota, postingQuota, onPostCreated, showToast }) => {
  const { t } = useLanguage();
  const currentQuota = quota || postingQuota;
  const [content, setContent] = useState('');
  const [privacy, setPrivacy] = useState('PUBLIC');
  const [mediaType, setMediaType] = useState('NONE');
  const [mediaPreviews, setMediaPreviews] = useState([]);
  const [mediaUrls, setMediaUrls] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);

  // Extract detected tags and mentions live
  const hashtagMatches = (content.match(/(?:^|\s)#([a-zA-Z0-9_]{2,30})/g) || []).map((t) => t.trim().toLowerCase());
  const mentionMatches = (content.match(/(?:^|\s)@([a-zA-Z0-9_]{2,30})/g) || []).map((m) => m.trim());
  const uniqueHashtags = Array.from(new Set(hashtagMatches));
  const uniqueMentions = Array.from(new Set(mentionMatches));

  // Determine posting eligibility from quota
  const friendCount = currentQuota ? (currentQuota.acceptedFriendsCount ?? currentQuota.friendCount ?? 0) : null;
  const isUnlimited = Boolean(
    currentQuota?.unlimited ||
    currentQuota?.dailyQuota === Infinity ||
    currentQuota?.dailyQuota === null ||
    currentQuota?.dailyLimit === 'Unlimited' ||
    currentQuota?.remainingToday === 'Unlimited'
  );
  const remainingPosts = currentQuota ? (currentQuota.remainingToday ?? currentQuota.remaining ?? 0) : null;
  const dailyLimit = currentQuota ? (currentQuota.dailyLimit ?? currentQuota.dailyQuota ?? 0) : null;
  const isZeroFriends = currentQuota !== null && friendCount === 0;
  const canPost = currentQuota
    ? (currentQuota.canPost ?? (isUnlimited || (remainingPosts !== null && remainingPosts > 0)))
    : true;

  const readAsDataURI = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });

  // Handle Image Selection (uploads genuinely to /api/public-space/media/upload)
  const handleImageSelect = async (e) => {
    setErrorMsg('');
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    if (mediaType === 'VIDEO') {
      setErrorMsg('A post cannot mix video and image files. Remove the video first.');
      return;
    }

    if (mediaUrls.length + files.length > 4) {
      setErrorMsg('You can attach a maximum of 4 images per post.');
      return;
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const maxSizeBytes = 10 * 1024 * 1024; // 10MB

    const validPreviews = [];
    const uploadedUrls = [];

    try {
      for (const file of files) {
        if (!allowedTypes.includes(file.type)) {
          setErrorMsg(`Invalid image format (${file.name}). Allowed: JPG, PNG, WEBP, GIF.`);
          return;
        }
        if (file.size > maxSizeBytes) {
          setErrorMsg(`Image "${file.name}" exceeds the maximum allowed size of 10 MB.`);
          return;
        }

        const dataUri = await readAsDataURI(file);
        const upRes = await publicSpaceAPI.uploadPostMedia({
          dataUri,
          fileName: file.name,
          mediaType: 'IMAGE'
        });
        validPreviews.push(URL.createObjectURL(file));
        uploadedUrls.push(upRes.url);
      }

      setMediaType('IMAGE');
      setMediaPreviews((prev) => [...prev, ...validPreviews]);
      setMediaUrls((prev) => [...prev, ...uploadedUrls]);
    } catch (err) {
      setErrorMsg(err.message || 'Image upload failed.');
    }

    if (imageInputRef.current) imageInputRef.current.value = '';
  };

  // Handle Video Selection (uploads genuinely to /api/public-space/media/upload)
  const handleVideoSelect = async (e) => {
    setErrorMsg('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (mediaType === 'IMAGE' && mediaPreviews.length > 0) {
      setErrorMsg('A post cannot mix video and image files. Clear existing images first.');
      return;
    }

    const allowedTypes = ['video/mp4', 'video/webm'];
    const maxSizeBytes = 18 * 1024 * 1024; // safe upload limit matching express 25mb JSON body

    if (!allowedTypes.includes(file.type)) {
      setErrorMsg(`Invalid video format (${file.name}). Allowed: MP4, WEBM.`);
      return;
    }
    if (file.size > maxSizeBytes) {
      setErrorMsg(`Video "${file.name}" exceeds the 18 MB upload limit.`);
      return;
    }

    try {
      const dataUri = await readAsDataURI(file);
      const upRes = await publicSpaceAPI.uploadPostMedia({
        dataUri,
        fileName: file.name,
        mediaType: 'VIDEO'
      });
      const previewUrl = URL.createObjectURL(file);
      setMediaType('VIDEO');
      setMediaPreviews([previewUrl]);
      setMediaUrls([upRes.url]);
    } catch (err) {
      setErrorMsg(err.message || 'Video upload failed.');
    }

    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  // Remove individual media preview
  const handleRemoveMedia = (index) => {
    const updatedPreviews = [...mediaPreviews];
    const updatedUrls = [...mediaUrls];
    updatedPreviews.splice(index, 1);
    updatedUrls.splice(index, 1);

    setMediaPreviews(updatedPreviews);
    setMediaUrls(updatedUrls);

    if (updatedPreviews.length === 0) {
      setMediaType('NONE');
    }
  };

  // Submit Post
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim()) {
      setErrorMsg('Please enter some text before posting.');
      return;
    }

    if (!canPost) {
      setErrorMsg(isZeroFriends ? 'You need at least 1 accepted friend to publish posts.' : 'You have reached your daily posting quota for today.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      const res = await publicSpaceAPI.createPost({
        content: content.trim(),
        mediaType,
        mediaUrls,
        privacy
      });

      if (res.success && res.post) {
        setContent('');
        setMediaType('NONE');
        setMediaPreviews([]);
        setMediaUrls([]);
        setPrivacy('PUBLIC');
        showToast('Post published to Public Space successfully!', 'success');
        if (onPostCreated) onPostCreated(res.post);
      } else {
        setErrorMsg(res.message || 'Failed to publish post.');
      }
    } catch (err) {
      if (err.status === 429) {
        setErrorMsg(err.data?.message || 'Daily posting quota exceeded. Add more friends to increase your limit!');
      } else if (err.status === 409) {
        setErrorMsg(err.data?.message || 'Duplicate post detected. Please modify your content before retrying.');
      } else {
        setErrorMsg(err.message || 'Failed to publish post. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ps-composer-card">
      {/* 0-Friends Quota Warning Banner */}
      {isZeroFriends && (
        <div className="ps-quota-zero-warning">
          <AlertCircle size={18} color="#ef4444" style={{ flexShrink: 0 }} />
          <div>
            <strong>Zero Friends Restriction:</strong> You currently have 0 accepted friends. Per UPVANTA guidelines, you need at least 1 accepted friend to publish posts (1 post/day).
          </div>
        </div>
      )}

      {/* Quota Exhausted Warning */}
      {!isZeroFriends && !canPost && (
        <div className="ps-quota-zero-warning">
          <AlertCircle size={18} color="#ef4444" style={{ flexShrink: 0 }} />
          <div>
            <strong>Daily Limit Reached:</strong> You have reached your daily posting quota for today. Your limit will reset at midnight UTC.
          </div>
        </div>
      )}

      {/* Top Input Row */}
      <div className="ps-composer-top">
        <div className="ps-avatar-circle">
          {user?.name ? user.name[0].toUpperCase() : 'U'}
        </div>
        <textarea
          className="ps-composer-textarea"
          placeholder={t('publicSpace.shareThoughts')}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            if (errorMsg) setErrorMsg('');
          }}
          disabled={loading || isZeroFriends}
        />
      </div>

      {/* Live Tags & Mentions Detection */}
      {(uniqueHashtags.length > 0 || uniqueMentions.length > 0) && (
        <div className="ps-tag-hints">
          {uniqueHashtags.map((tag) => (
            <span key={tag} className="ps-tag-pill">{tag}</span>
          ))}
          {uniqueMentions.map((men) => (
            <span key={men} className="ps-mention-pill">{men}</span>
          ))}
        </div>
      )}

      {/* Media Previews Grid */}
      {mediaPreviews.length > 0 && (
        <div className="ps-media-previews">
          {mediaPreviews.map((src, idx) => (
            <div key={idx} className="ps-preview-item">
              {mediaType === 'VIDEO' ? (
                <video src={src} muted controls />
              ) : (
                <img src={src} alt={`Upload preview ${idx + 1}`} />
              )}
              <button
                type="button"
                className="ps-preview-remove-btn"
                onClick={() => handleRemoveMedia(idx)}
                title="Remove asset"
                aria-label="Remove media"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Error Message Alert */}
      {errorMsg && (
        <div style={{ color: '#ef4444', fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <AlertCircle size={15} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Hidden File Inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        style={{ display: 'none' }}
        onChange={handleImageSelect}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/mp4,video/webm"
        style={{ display: 'none' }}
        onChange={handleVideoSelect}
      />

      {/* Bottom Controls Bar */}
      <div className="ps-composer-controls">
        <div className="ps-composer-attachments">
          <button
            type="button"
            className="ps-attach-btn"
            onClick={() => imageInputRef.current?.click()}
            disabled={loading || isZeroFriends || mediaType === 'VIDEO'}
            title="Attach images (up to 4, max 10MB each)"
          >
            <Image size={16} color="#38bdf8" />
            <span>Photo</span>
          </button>

          <button
            type="button"
            className="ps-attach-btn"
            onClick={() => videoInputRef.current?.click()}
            disabled={loading || isZeroFriends || (mediaType === 'IMAGE' && mediaPreviews.length > 0)}
            title="Attach video (up to 1, max 100MB)"
          >
            <Video size={16} color="#a855f7" />
            <span>Video</span>
          </button>

          {/* Privacy Dropdown */}
          <select
            className="ps-privacy-select"
            value={privacy}
            onChange={(e) => setPrivacy(e.target.value)}
            disabled={loading || isZeroFriends}
            title="Select who can view this post"
          >
            <option value="PUBLIC">🌐 {t('publicSpace.privacyPublic')}</option>
            <option value="FRIENDS_ONLY">👥 {t('publicSpace.privacyFriends')}</option>
            <option value="PRIVATE">🔒 {t('publicSpace.privacyPrivate')}</option>
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {currentQuota && (
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {isUnlimited
                ? t('publicSpace.unlimitedPosts')
                : t('publicSpace.postsLeftToday', {
                    remaining: remainingPosts ?? 0,
                    limit: dailyLimit ?? 0
                  })}
            </span>
          )}

          <button
            type="button"
            className="ps-publish-btn"
            onClick={handleSubmit}
            disabled={loading || !content.trim() || isZeroFriends || !canPost}
          >
            <Send size={15} />
            <span>{loading ? t('publicSpace.publishing') : t('publicSpace.publishPost')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
