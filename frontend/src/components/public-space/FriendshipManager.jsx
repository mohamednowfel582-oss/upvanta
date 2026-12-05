import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  Clock,
  ShieldAlert,
  Check,
  X,
  UserMinus,
  Ban,
  Send,
  Search,
  RefreshCw,
  Unlock
} from 'lucide-react';
import { publicSpaceAPI } from '../../services/api';

export const FriendshipManager = ({ onUpdate, showToast }) => {
  const [subTab, setSubTab] = useState('friends'); // 'friends' | 'received' | 'sent' | 'blocked'
  const [friendsList, setFriendsList] = useState([]);
  const [receivedList, setReceivedList] = useState([]);
  const [sentList, setSentList] = useState([]);
  const [blockedList, setBlockedList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [targetUserId, setTargetUserId] = useState('');
  const [sendingRequest, setSendingRequest] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      if (subTab === 'friends') {
        const res = await publicSpaceAPI.getFriends();
        setFriendsList(res?.friends || []);
      } else if (subTab === 'received') {
        const res = await publicSpaceAPI.getPendingFriendRequests();
        setReceivedList(res?.incoming || res?.requests || []);
      } else if (subTab === 'sent') {
        const res = await publicSpaceAPI.getSentFriendRequests();
        setSentList(res?.outgoing || res?.requests || []);
      } else if (subTab === 'blocked') {
        const res = await publicSpaceAPI.getBlockedUsers();
        setBlockedList(res?.blockedUsers || []);
      }
    } catch (err) {
      showToast && showToast(err.message || 'Failed to load friendship data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [subTab]);

  const handleSendRequest = async (e) => {
    e.preventDefault();
    if (!targetUserId.trim()) return;

    setSendingRequest(true);
    try {
      await publicSpaceAPI.sendFriendRequest(targetUserId.trim());
      showToast && showToast('Friend request sent successfully!', 'success');
      setTargetUserId('');
      if (subTab === 'sent') {
        loadData();
      }
      if (onUpdate) onUpdate();
    } catch (err) {
      showToast && showToast(err.message || 'Could not send friend request', 'error');
    } finally {
      setSendingRequest(false);
    }
  };

  const handleAcceptRequest = async (requestId, name) => {
    try {
      await publicSpaceAPI.respondFriendRequest(requestId, 'ACCEPT');
      showToast && showToast(`You and ${name || 'User'} are now friends!`, 'success');
      setReceivedList((prev) => prev.filter((r) => (r._id || r.requestId) !== requestId));
      if (onUpdate) onUpdate();
    } catch (err) {
      showToast && showToast(err.message || 'Failed to accept request', 'error');
    }
  };

  const handleDeclineRequest = async (requestId) => {
    try {
      await publicSpaceAPI.respondFriendRequest(requestId, 'REJECT');
      showToast && showToast('Request declined', 'info');
      setReceivedList((prev) => prev.filter((r) => (r._id || r.requestId) !== requestId));
      if (onUpdate) onUpdate();
    } catch (err) {
      showToast && showToast(err.message || 'Failed to decline request', 'error');
    }
  };

  const handleCancelSent = async (requestId) => {
    try {
      await publicSpaceAPI.cancelFriendRequest(requestId);
      showToast && showToast('Friend request cancelled', 'info');
      setSentList((prev) => prev.filter((r) => (r._id || r.requestId) !== requestId));
      if (onUpdate) onUpdate();
    } catch (err) {
      showToast && showToast(err.message || 'Failed to cancel request', 'error');
    }
  };

  const handleRemoveFriend = async (friendId, name) => {
    if (!window.confirm(`Are you sure you want to remove ${name || 'this friend'} from your friends list?`)) {
      return;
    }
    try {
      await publicSpaceAPI.removeFriend(friendId);
      showToast && showToast('Friend removed', 'info');
      setFriendsList((prev) => prev.filter((f) => f.user?._id !== friendId && f._id !== friendId));
      if (onUpdate) onUpdate();
    } catch (err) {
      showToast && showToast(err.message || 'Failed to remove friend', 'error');
    }
  };

  const handleBlockUser = async (userId, name) => {
    if (!window.confirm(`Block ${name || 'this user'}? You won't see their posts or interactions.`)) {
      return;
    }
    try {
      await publicSpaceAPI.blockUser(userId);
      showToast && showToast('User blocked', 'info');
      setFriendsList((prev) => prev.filter((f) => f.user?._id !== userId && f._id !== userId));
      if (onUpdate) onUpdate();
    } catch (err) {
      showToast && showToast(err.message || 'Failed to block user', 'error');
    }
  };

  const handleUnblockUser = async (userId, name) => {
    try {
      await publicSpaceAPI.unblockUser(userId);
      showToast && showToast(`Unblocked ${name || 'user'}`, 'success');
      setBlockedList((prev) => prev.filter((b) => b._id !== userId && b.recipient?._id !== userId));
      if (onUpdate) onUpdate();
    } catch (err) {
      showToast && showToast(err.message || 'Failed to unblock user', 'error');
    }
  };

  const filteredFriends = friendsList.filter((f) => {
    const u = f.user || f;
    const q = searchTerm.toLowerCase();
    return (
      (u.name && u.name.toLowerCase().includes(q)) ||
      (u.channelName && u.channelName.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q))
    );
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header & Send Request Form */}
      <div
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-color)',
          borderRadius: '16px',
          padding: '20px'
        }}
      >
        <h2 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: '6px' }}>
          Friends & Social Circle
        </h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '16px' }}>
          Connect with friends to expand your daily posting limits and see friends-only stories.
        </p>

        <form onSubmit={handleSendRequest} style={{ display: 'flex', gap: '10px' }}>
          <input
            type="text"
            placeholder="Enter User ID to send friend request..."
            value={targetUserId}
            onChange={(e) => setTargetUserId(e.target.value)}
            style={{
              flex: 1,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-primary)',
              padding: '10px 16px',
              borderRadius: '12px',
              fontSize: '0.88rem',
              outline: 'none'
            }}
          />
          <button
            type="submit"
            disabled={sendingRequest || !targetUserId.trim()}
            className="ps-publish-btn"
            style={{ padding: '10px 20px', borderRadius: '12px' }}
          >
            <Send size={15} />
            <span>{sendingRequest ? 'Sending...' : 'Add Friend'}</span>
          </button>
        </form>
      </div>

      {/* Sub Tabs Navigation */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          borderBottom: '1px solid var(--border-color)',
          paddingBottom: '8px'
        }}
      >
        <button
          onClick={() => setSubTab('friends')}
          className={`ps-tab-btn ${subTab === 'friends' ? 'active' : ''}`}
        >
          <Users size={16} />
          <span>Active Friends</span>
          {friendsList.length > 0 && subTab === 'friends' && (
            <span style={{ fontSize: '0.75rem', opacity: 0.8 }}>({friendsList.length})</span>
          )}
        </button>

        <button
          onClick={() => setSubTab('received')}
          className={`ps-tab-btn ${subTab === 'received' ? 'active' : ''}`}
        >
          <UserPlus size={16} />
          <span>Received</span>
          {receivedList.length > 0 && (
            <span className="ps-nav-badge">{receivedList.length}</span>
          )}
        </button>

        <button
          onClick={() => setSubTab('sent')}
          className={`ps-tab-btn ${subTab === 'sent' ? 'active' : ''}`}
        >
          <Clock size={16} />
          <span>Sent</span>
        </button>

        <button
          onClick={() => setSubTab('blocked')}
          className={`ps-tab-btn ${subTab === 'blocked' ? 'active' : ''}`}
        >
          <ShieldAlert size={16} />
          <span>Blocked</span>
        </button>

        <button
          onClick={loadData}
          className="ps-icon-btn"
          style={{ marginLeft: 'auto' }}
          title="Refresh list"
        >
          <RefreshCw size={15} className={loading ? 'spin' : ''} />
        </button>
      </div>

      {/* Main Tab Content */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
          Loading circle...
        </div>
      ) : (
        <>
          {/* SubTab 1: Active Friends */}
          {subTab === 'friends' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {friendsList.length > 4 && (
                <div style={{ position: 'relative' }}>
                  <Search
                    size={16}
                    style={{ position: 'absolute', left: '12px', top: '12px', color: 'var(--text-muted)' }}
                  />
                  <input
                    type="text"
                    placeholder="Search your friends..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={{
                      width: '100%',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-color)',
                      color: 'var(--text-primary)',
                      padding: '10px 14px 10px 38px',
                      borderRadius: '12px',
                      fontSize: '0.88rem'
                    }}
                  />
                </div>
              )}

              {filteredFriends.length === 0 ? (
                <div
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px dashed var(--border-color)',
                    borderRadius: '16px',
                    padding: '40px 20px',
                    textAlign: 'center',
                    color: 'var(--text-muted)'
                  }}
                >
                  <Users size={36} style={{ margin: '0 auto 12px', opacity: 0.5 }} />
                  <p style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                    No friends connected yet
                  </p>
                  <p style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                    Send friend requests using user IDs to unlock posting and share posts privately.
                  </p>
                </div>
              ) : (
                filteredFriends.map((f) => {
                  const u = f.user || f;
                  const friendId = u._id;

                  return (
                    <div
                      key={friendId || f._id}
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '14px',
                        padding: '14px 18px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div className="ps-avatar-circle">
                          {u.name ? u.name[0].toUpperCase() : 'U'}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.94rem' }}>{u.name || 'User'}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            {(u.channelName || 'creator').startsWith('@') ? u.channelName : `@${u.channelName || 'creator'}`} • Friends since{' '}
                            {f.updatedAt || f.createdAt || f.since ? new Date(f.updatedAt || f.createdAt || f.since).toLocaleDateString() : 'recently'}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          onClick={() => handleRemoveFriend(friendId, u.name)}
                          className="ps-btn-decline"
                          style={{ display: 'flex', alignItems: 'center', gap: '5px' }}
                          title="Remove Friend"
                        >
                          <UserMinus size={14} />
                          <span>Remove</span>
                        </button>
                        <button
                          onClick={() => handleBlockUser(friendId, u.name)}
                          className="ps-btn-decline"
                          style={{ display: 'flex', alignItems: 'center', gap: '5px' }}
                          title="Block User"
                        >
                          <Ban size={14} />
                          <span>Block</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* SubTab 2: Received Requests */}
          {subTab === 'received' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {receivedList.length === 0 ? (
                <div
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px dashed var(--border-color)',
                    borderRadius: '16px',
                    padding: '40px 20px',
                    textAlign: 'center',
                    color: 'var(--text-muted)'
                  }}
                >
                  <UserPlus size={36} style={{ margin: '0 auto 12px', opacity: 0.5 }} />
                  <p>No incoming friend requests at this time</p>
                </div>
              ) : (
                receivedList.map((req) => {
                  const reqId = req._id || req.requestId;
                  const requester = req.requester || req.user || {};

                  return (
                    <div
                      key={reqId}
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '14px',
                        padding: '14px 18px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div className="ps-avatar-circle">
                          {requester.name ? requester.name[0].toUpperCase() : 'U'}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.94rem' }}>
                            {requester.name || 'User'}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            @{requester.channelName || 'creator'} • Received{' '}
                            {new Date(req.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          onClick={() => handleAcceptRequest(reqId, requester.name)}
                          className="ps-btn-accept"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '7px 14px',
                            fontSize: '0.84rem'
                          }}
                        >
                          <Check size={15} />
                          <span>Accept</span>
                        </button>
                        <button
                          onClick={() => handleDeclineRequest(reqId)}
                          className="ps-btn-decline"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '7px 14px',
                            fontSize: '0.84rem'
                          }}
                        >
                          <X size={15} />
                          <span>Decline</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* SubTab 3: Sent Requests */}
          {subTab === 'sent' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {sentList.length === 0 ? (
                <div
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px dashed var(--border-color)',
                    borderRadius: '16px',
                    padding: '40px 20px',
                    textAlign: 'center',
                    color: 'var(--text-muted)'
                  }}
                >
                  <Clock size={36} style={{ margin: '0 auto 12px', opacity: 0.5 }} />
                  <p>No pending outgoing friend requests</p>
                </div>
              ) : (
                sentList.map((req) => {
                  const reqId = req._id || req.requestId;
                  const recipient = req.recipient || req.user || {};

                  return (
                    <div
                      key={reqId}
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '14px',
                        padding: '14px 18px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div className="ps-avatar-circle">
                          {recipient.name ? recipient.name[0].toUpperCase() : 'U'}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.94rem' }}>
                            {recipient.name || 'User'}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            @{recipient.channelName || 'creator'} • Sent{' '}
                            {new Date(req.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => handleCancelSent(reqId)}
                        className="ps-btn-decline"
                        style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                      >
                        <X size={14} />
                        <span>Cancel Request</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* SubTab 4: Blocked Users */}
          {subTab === 'blocked' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {blockedList.length === 0 ? (
                <div
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px dashed var(--border-color)',
                    borderRadius: '16px',
                    padding: '40px 20px',
                    textAlign: 'center',
                    color: 'var(--text-muted)'
                  }}
                >
                  <ShieldAlert size={36} style={{ margin: '0 auto 12px', opacity: 0.5 }} />
                  <p>You haven't blocked anyone</p>
                </div>
              ) : (
                blockedList.map((item) => {
                  const u = item.recipient || item;
                  const blockedId = u._id || item._id;

                  return (
                    <div
                      key={blockedId}
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '14px',
                        padding: '14px 18px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div className="ps-avatar-circle">
                          {u.name ? u.name[0].toUpperCase() : 'B'}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.94rem' }}>{u.name || 'Blocked User'}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            @{u.channelName || 'creator'}
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => handleUnblockUser(blockedId, u.name)}
                        className="ps-btn-decline"
                        style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                      >
                        <Unlock size={14} />
                        <span>Unblock</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default FriendshipManager;
