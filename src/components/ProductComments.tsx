import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Check,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  Loader2,
  MessageCircle,
  Pencil,
  Send,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from './AuthProvider';
import { ConfirmDialog } from './ConfirmDialog';
import { getGuestContact, getOrCreateGuestId, saveGuestContact } from '../lib/guestStore';

interface ProductCommentDoc {
  id: string;
  productId: string;
  parentId: string;
  replyToName: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  isAdminAuthor: boolean;
  content: string;
  likesCount: number;
  createdAt: any;
  updatedAt: any;
}

interface ProductCommentsProps {
  productId: string;
  productName: string;
  className?: string;
}

const LIKED_COMMENTS_KEY = 'mushroom_liked_comments';
const COMMENT_MAX_LENGTH = 1000;

function readLikedComments(): string[] {
  try {
    const raw = localStorage.getItem(LIKED_COMMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function writeLikedComments(ids: string[]): void {
  try {
    localStorage.setItem(LIKED_COMMENTS_KEY, JSON.stringify(ids.slice(-300)));
  } catch {
    // ignore storage quota errors
  }
}

function createCommentId(): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `cmt_${Date.now().toString(36)}_${randomPart}`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'K';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatRelativeVi(ts: any): string {
  const date: Date | null =
    ts && typeof ts.toDate === 'function' ? ts.toDate() : ts instanceof Date ? ts : null;
  if (!date) return 'Vừa xong';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 45) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} ngày trước`;
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

interface AvatarProps {
  name: string;
  avatarUrl?: string;
  isAdminAuthor?: boolean;
  size?: 'md' | 'sm';
}

const CommentAvatar: React.FC<AvatarProps> = ({ name, avatarUrl, isAdminAuthor, size = 'md' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const dim = size === 'sm' ? 'w-7 h-7 text-[10px]' : 'w-9 h-9 text-xs';

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        onError={() => setImgFailed(true)}
        referrerPolicy="no-referrer"
        className={`${dim} rounded-full object-cover shrink-0 border border-stone-200`}
      />
    );
  }

  return (
    <div
      className={`${dim} rounded-full shrink-0 flex items-center justify-center font-bold select-none ${
        isAdminAuthor ? 'bg-emerald-800 text-white' : 'bg-stone-200 text-stone-700'
      }`}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
};

export const ProductComments: React.FC<ProductCommentsProps> = ({
  productId,
  productName,
  className = '',
}) => {
  const { user, profile } = useAuth();
  const isAdmin = profile?.role === 'admin' || user?.email === 'nguyencam94@gmail.com';

  const [comments, setComments] = useState<ProductCommentDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortMode, setSortMode] = useState<'newest' | 'oldest'>('newest');

  const [guestName, setGuestName] = useState(() => getGuestContact().customerName || '');
  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [replyTarget, setReplyTarget] = useState<{
    rootId: string;
    replyToName: string;
  } | null>(null);
  const [replyText, setReplyText] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);

  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});
  const [likedIds, setLikedIds] = useState<string[]>(() => readLikedComments());
  const [likingIds, setLikingIds] = useState<Record<string, boolean>>({});

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<ProductCommentDoc | null>(null);
  const [deleting, setDeleting] = useState(false);

  const replyInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!productId) return;
    setLoading(true);
    setReplyTarget(null);
    setEditingId(null);

    const q = query(
      collection(db, 'products', productId, 'comments'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: ProductCommentDoc[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          list.push({
            id: docSnap.id,
            productId: data.productId || productId,
            parentId: data.parentId || '',
            replyToName: data.replyToName || '',
            authorId: data.authorId || '',
            authorName: data.authorName || 'Khách hàng',
            authorAvatar: data.authorAvatar || '',
            isAdminAuthor: Boolean(data.isAdminAuthor),
            content: data.content || '',
            likesCount: typeof data.likesCount === 'number' ? data.likesCount : 0,
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          });
        });
        setComments(list);
        setLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `products/${productId}/comments`);
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [productId]);

  useEffect(() => {
    if (replyTarget && replyInputRef.current) {
      replyInputRef.current.focus();
    }
  }, [replyTarget]);

  const { rootComments, repliesByParent, totalCount } = useMemo(() => {
    const roots: ProductCommentDoc[] = [];
    const repliesMap: Record<string, ProductCommentDoc[]> = {};

    for (const c of comments) {
      if (!c.parentId) {
        roots.push(c);
      } else {
        if (!repliesMap[c.parentId]) repliesMap[c.parentId] = [];
        repliesMap[c.parentId].push(c);
      }
    }

    const sortedRoots = [...roots].sort((a, b) => {
      const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : Date.now();
      const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : Date.now();
      return sortMode === 'newest' ? tb - ta : ta - tb;
    });

    return {
      rootComments: sortedRoots,
      repliesByParent: repliesMap,
      totalCount: comments.length,
    };
  }, [comments, sortMode]);

  const currentAuthorName = user
    ? (profile?.displayName || user.displayName || (isAdmin ? 'Trại Nấm Sò' : 'Khách hàng')).trim()
    : guestName.trim();

  const currentAuthorAvatar = user?.photoURL || profile?.photoURL || '';

  const persistGuestNameIfNeeded = (name: string) => {
    if (user || !name) return;
    const prev = getGuestContact();
    if (prev.customerName !== name) {
      saveGuestContact({ ...prev, customerName: name });
    }
  };

  const canManageComment = (comment: ProductCommentDoc) => {
    if (isAdmin) return true;
    return Boolean(user && comment.authorId === user.uid);
  };

  const handlePostComment = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = newComment.trim();
    if (!trimmed) return;
    if (trimmed.length > COMMENT_MAX_LENGTH) {
      toast.error(`Bình luận tối đa ${COMMENT_MAX_LENGTH} ký tự.`);
      return;
    }

    const displayName = user
      ? currentAuthorName.slice(0, 80) || 'Khách hàng'
      : guestName.trim().slice(0, 80) || 'Khách hàng';

    if (!user && !guestName.trim()) {
      toast.error('Vui lòng nhập tên của bạn trước khi gửi bình luận.');
      return;
    }

    setSubmitting(true);
    const commentId = createCommentId();
    const authorId = user ? user.uid : getOrCreateGuestId();

    try {
      persistGuestNameIfNeeded(displayName);
      await setDoc(doc(db, 'products', productId, 'comments', commentId), {
        productId,
        parentId: '',
        replyToName: '',
        authorId,
        authorName: displayName,
        authorAvatar: currentAuthorAvatar.slice(0, 500),
        isAdminAuthor: isAdmin,
        content: trimmed,
        likesCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewComment('');
      toast.success('Đã đăng bình luận!');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `products/${productId}/comments/${commentId}`);
      toast.error('Không thể gửi bình luận. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const openReplyBox = (rootId: string, replyToName: string) => {
    setReplyTarget({ rootId, replyToName });
    setReplyText('');
    setExpandedThreads((prev) => ({ ...prev, [rootId]: true }));
  };

  const handlePostReply = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!replyTarget) return;
    const trimmed = replyText.trim();
    if (!trimmed) return;
    if (trimmed.length > COMMENT_MAX_LENGTH) {
      toast.error(`Phản hồi tối đa ${COMMENT_MAX_LENGTH} ký tự.`);
      return;
    }

    const displayName = user
      ? currentAuthorName.slice(0, 80) || 'Khách hàng'
      : guestName.trim().slice(0, 80) || 'Khách hàng';

    if (!user && !guestName.trim()) {
      toast.error('Vui lòng nhập tên của bạn ở ô phía trên trước khi trả lời.');
      return;
    }

    setSubmittingReply(true);
    const replyId = createCommentId();
    const authorId = user ? user.uid : getOrCreateGuestId();

    try {
      persistGuestNameIfNeeded(displayName);
      await setDoc(doc(db, 'products', productId, 'comments', replyId), {
        productId,
        parentId: replyTarget.rootId,
        replyToName: replyTarget.replyToName.slice(0, 80),
        authorId,
        authorName: displayName,
        authorAvatar: currentAuthorAvatar.slice(0, 500),
        isAdminAuthor: isAdmin,
        content: trimmed,
        likesCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setExpandedThreads((prev) => ({ ...prev, [replyTarget.rootId]: true }));
      setReplyText('');
      setReplyTarget(null);
      toast.success('Đã gửi phản hồi!');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `products/${productId}/comments/${replyId}`);
      toast.error('Không thể gửi phản hồi. Vui lòng thử lại.');
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleToggleLike = async (comment: ProductCommentDoc) => {
    if (likingIds[comment.id]) return;
    const alreadyLiked = likedIds.includes(comment.id);
    if (alreadyLiked && comment.likesCount <= 0) {
      const next = likedIds.filter((id) => id !== comment.id);
      setLikedIds(next);
      writeLikedComments(next);
      return;
    }

    setLikingIds((prev) => ({ ...prev, [comment.id]: true }));
    const delta = alreadyLiked ? -1 : 1;
    const nextLiked = alreadyLiked
      ? likedIds.filter((id) => id !== comment.id)
      : [...likedIds, comment.id];

    setLikedIds(nextLiked);
    writeLikedComments(nextLiked);

    try {
      await updateDoc(doc(db, 'products', productId, 'comments', comment.id), {
        likesCount: increment(delta),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      // revert local liked toggle on failure
      setLikedIds(likedIds);
      writeLikedComments(likedIds);
      handleFirestoreError(error, OperationType.UPDATE, `products/${productId}/comments/${comment.id}`);
      toast.error('Không thể cập nhật lượt thích.');
    } finally {
      setLikingIds((prev) => ({ ...prev, [comment.id]: false }));
    }
  };

  const startEdit = (comment: ProductCommentDoc) => {
    setEditingId(comment.id);
    setEditDraft(comment.content);
  };

  const handleSaveEdit = async (comment: ProductCommentDoc) => {
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    if (trimmed === comment.content) {
      setEditingId(null);
      return;
    }

    setSavingEdit(true);
    try {
      await updateDoc(doc(db, 'products', productId, 'comments', comment.id), {
        content: trimmed.slice(0, COMMENT_MAX_LENGTH),
        updatedAt: serverTimestamp(),
      });
      setEditingId(null);
      toast.success('Đã cập nhật bình luận');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `products/${productId}/comments/${comment.id}`);
      toast.error('Không thể sửa bình luận.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const childReplies = repliesByParent[pendingDelete.id] || [];
      if (isAdmin && childReplies.length > 0) {
        for (const reply of childReplies) {
          await deleteDoc(doc(db, 'products', productId, 'comments', reply.id));
        }
      }
      await deleteDoc(doc(db, 'products', productId, 'comments', pendingDelete.id));
      toast.success('Đã xóa bình luận');
      setPendingDelete(null);
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `products/${productId}/comments/${pendingDelete.id}`
      );
      toast.error('Không thể xóa bình luận.');
    } finally {
      setDeleting(false);
    }
  };

  const renderCommentBubble = (comment: ProductCommentDoc, isReply = false, rootId = comment.id) => {
    const isLiked = likedIds.includes(comment.id);
    const isEditing = editingId === comment.id;
    const manageable = canManageComment(comment);

    return (
      <div key={comment.id} className="flex items-start gap-2.5 min-w-0">
        <CommentAvatar
          name={comment.authorName}
          avatarUrl={comment.authorAvatar}
          isAdminAuthor={comment.isAdminAuthor}
          size={isReply ? 'sm' : 'md'}
        />

        <div className="flex-1 min-w-0 space-y-1">
          {isEditing ? (
            <div className="bg-stone-50 border border-stone-200 rounded-2xl p-2.5 space-y-2">
              <textarea
                rows={2}
                value={editDraft}
                maxLength={COMMENT_MAX_LENGTH}
                onChange={(e) => setEditDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSaveEdit(comment);
                  } else if (e.key === 'Escape') {
                    setEditingId(null);
                  }
                }}
                className="w-full bg-white border border-stone-200 rounded-xl px-3 py-2 text-sm text-stone-800 outline-none focus:border-emerald-800 resize-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="px-2.5 py-1 text-xs font-semibold text-stone-500 hover:text-stone-800 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={savingEdit || !editDraft.trim()}
                  onClick={() => handleSaveEdit(comment)}
                  className="px-3 py-1 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                >
                  {savingEdit && <Loader2 className="w-3 h-3 animate-spin" />}
                  Lưu
                </button>
              </div>
            </div>
          ) : (
            <div className="relative inline-block max-w-full bg-stone-100/90 rounded-2xl px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-snug">
                <span className="text-[13px] font-bold text-stone-900 break-words">
                  {comment.authorName}
                </span>
                {comment.isAdminAuthor && (
                  <span className="text-[11px] font-semibold text-emerald-800 inline-flex items-center gap-0.5">
                    · <Check className="w-3 h-3" /> Chủ trại
                  </span>
                )}
              </div>

              <p className="text-sm text-stone-800 leading-relaxed whitespace-pre-wrap break-words mt-0.5">
                {isReply && comment.replyToName && (
                  <span className="font-semibold text-emerald-800 mr-1.5">
                    @{comment.replyToName}
                  </span>
                )}
                {comment.content}
              </p>

              {comment.likesCount > 0 && (
                <span
                  className="absolute -bottom-2 -right-2 inline-flex items-center gap-1 px-1.5 py-0.5 bg-white border border-stone-200 rounded-full text-[11px] font-mono font-bold text-stone-700 shadow-xs tabular-nums"
                  title={`${comment.likesCount} lượt thích`}
                >
                  <ThumbsUp className="w-2.5 h-2.5 text-emerald-800 fill-emerald-800" />
                  {comment.likesCount}
                </span>
              )}
            </div>
          )}

          {/* Facebook-style inline action row */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-2 pt-0.5 text-[12px] text-stone-500">
            <button
              type="button"
              onClick={() => handleToggleLike(comment)}
              disabled={Boolean(likingIds[comment.id])}
              className={`font-semibold transition-colors cursor-pointer ${
                isLiked ? 'text-emerald-800' : 'hover:text-stone-900'
              }`}
            >
              {isLiked ? 'Đã thích' : 'Thích'}
            </button>
            <button
              type="button"
              onClick={() => openReplyBox(rootId, comment.authorName)}
              className="font-semibold hover:text-stone-900 transition-colors cursor-pointer"
            >
              Trả lời
            </button>
            {manageable && (
              <>
                <button
                  type="button"
                  onClick={() => startEdit(comment)}
                  className="font-medium hover:text-stone-900 transition-colors inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  Sửa
                </button>
                <button
                  type="button"
                  onClick={() => setPendingDelete(comment)}
                  className="font-medium text-stone-500 hover:text-red-700 transition-colors inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Xóa
                </button>
              </>
            )}
            <span className="text-[11px] text-stone-400">
              {formatRelativeVi(comment.createdAt)}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label="Bình luận hỏi đáp mua nấm"
      className={`bg-white border border-stone-200 rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-5 ${className}`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-100">
        <div className="flex items-center gap-2 min-w-0">
          <MessageCircle className="w-5 h-5 text-emerald-800 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-stone-900 font-display leading-tight">
              Bình luận & Hỏi đáp
              <span className="ml-2 text-xs font-mono font-semibold text-stone-500 tabular-nums">
                ({totalCount})
              </span>
            </h2>
            <p className="text-[11px] sm:text-xs text-stone-500 truncate">
              Đang hỏi về {productName} · Không cần đăng nhập vẫn bình luận được
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSortMode((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
          className="text-xs font-semibold text-stone-600 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer shrink-0"
        >
          <span>{sortMode === 'newest' ? 'Mới nhất' : 'Cũ nhất'}</span>
          {sortMode === 'newest' ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Main Composer */}
      <form onSubmit={handlePostComment} className="flex items-start gap-2.5 sm:gap-3">
        <CommentAvatar
          name={user ? currentAuthorName : guestName || 'K'}
          avatarUrl={currentAuthorAvatar}
          isAdminAuthor={isAdmin}
        />

        <div className="flex-1 min-w-0 space-y-2">
          {!user && (
            <input
              type="text"
              value={guestName}
              maxLength={80}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Tên của bạn (VD: Chị Lan, Anh Minh)..."
              className="w-full sm:w-72 h-9 bg-[#FAF9F6] border border-stone-200 rounded-xl px-3 text-xs sm:text-sm font-medium text-stone-800 placeholder:text-stone-400 outline-none focus:border-emerald-800"
            />
          )}

          <div className="flex items-end gap-2 bg-stone-100/90 border border-stone-200/80 rounded-2xl px-3.5 py-2 focus-within:border-emerald-800 focus-within:bg-white transition-colors">
            <textarea
              rows={1}
              value={newComment}
              maxLength={COMMENT_MAX_LENGTH}
              onChange={(e) => setNewComment(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handlePostComment();
                }
              }}
              placeholder="Viết bình luận hỏi giá, đặt nấm..."
              className="flex-1 bg-transparent text-sm text-stone-900 placeholder:text-stone-400 outline-none resize-none leading-relaxed max-h-28"
            />
            <button
              type="submit"
              disabled={submitting || !newComment.trim()}
              aria-label="Gửi bình luận"
              className="w-8 h-8 rounded-full bg-emerald-800 hover:bg-emerald-900 text-white flex items-center justify-center shrink-0 transition-colors disabled:bg-stone-300 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </div>
          <p className="text-[11px] text-stone-400 pl-1">
            Nhấn Enter để gửi · Tránh để lại số điện thoại công khai, dùng nút Đặt hàng ngay để giữ đơn riêng tư.
          </p>
        </div>
      </form>

      {/* Comment List */}
      {loading ? (
        <div className="py-8 flex items-center justify-center gap-2 text-stone-500 text-sm">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-800" />
          <span>Đang tải bình luận...</span>
        </div>
      ) : rootComments.length === 0 ? (
        <div className="py-8 px-4 text-center bg-[#FAF9F6] border border-dashed border-stone-200 rounded-2xl">
          <p className="text-sm font-medium text-stone-600">
            Chưa có bình luận nào cho {productName}.
          </p>
          <p className="text-xs text-stone-400 mt-1">
            Hãy đặt câu hỏi đầu tiên — chủ trại sẽ phản hồi trực tiếp ngay tại đây!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {rootComments.map((root) => {
            const replies = repliesByParent[root.id] || [];
            const isReplyingHere = replyTarget?.rootId === root.id;
            const autoShowReplies = replies.length <= 2 || isReplyingHere;
            const isExpanded = expandedThreads[root.id] ?? autoShowReplies;

            return (
              <div key={root.id} className="space-y-2.5">
                {renderCommentBubble(root, false, root.id)}

                {/* Replies Thread */}
                {(replies.length > 0 || isReplyingHere) && (
                  <div className="relative pl-10 sm:pl-12 space-y-2.5">
                    {/* Subtle Facebook-style hairline connector */}
                    <div
                      aria-hidden="true"
                      className="absolute left-4 sm:left-4.5 top-0 bottom-3 w-px bg-stone-200"
                    />

                    {replies.length > 0 && !isExpanded && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedThreads((prev) => ({ ...prev, [root.id]: true }))
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-emerald-800 cursor-pointer py-0.5"
                      >
                        <CornerDownRight className="w-3.5 h-3.5" />
                        <span>Xem {replies.length} phản hồi</span>
                      </button>
                    )}

                    {isExpanded &&
                      replies.map((reply) => renderCommentBubble(reply, true, root.id))}

                    {replies.length > 2 && isExpanded && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedThreads((prev) => ({ ...prev, [root.id]: false }))
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-stone-400 hover:text-stone-700 cursor-pointer pl-1"
                      >
                        <span>Ẩn phản hồi</span>
                      </button>
                    )}

                    {isReplyingHere && replyTarget && (
                      <form
                        onSubmit={handlePostReply}
                        className="flex items-start gap-2 pt-1"
                      >
                        <CommentAvatar
                          name={user ? currentAuthorName : guestName || 'K'}
                          avatarUrl={currentAuthorAvatar}
                          isAdminAuthor={isAdmin}
                          size="sm"
                        />
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-stone-500 pl-1">
                            <span>
                              Đang trả lời{' '}
                              <span className="font-semibold text-stone-800">
                                @{replyTarget.replyToName}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setReplyTarget(null)}
                              className="text-stone-400 hover:text-stone-700 inline-flex items-center gap-0.5 cursor-pointer"
                              aria-label="Hủy trả lời"
                            >
                              <X className="w-3 h-3" /> Hủy
                            </button>
                          </div>

                          <div className="flex items-end gap-2 bg-stone-100/90 border border-stone-200 rounded-2xl px-3 py-1.5 focus-within:border-emerald-800 focus-within:bg-white transition-colors">
                            <textarea
                              ref={replyInputRef}
                              rows={1}
                              value={replyText}
                              maxLength={COMMENT_MAX_LENGTH}
                              onChange={(e) => setReplyText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  handlePostReply();
                                } else if (e.key === 'Escape') {
                                  setReplyTarget(null);
                                }
                              }}
                              placeholder={`Trả lời ${replyTarget.replyToName}...`}
                              className="flex-1 bg-transparent text-sm text-stone-900 placeholder:text-stone-400 outline-none resize-none leading-relaxed max-h-24"
                            />
                            <button
                              type="submit"
                              disabled={submittingReply || !replyText.trim()}
                              aria-label="Gửi phản hồi"
                              className="w-7 h-7 rounded-full bg-emerald-800 hover:bg-emerald-900 text-white flex items-center justify-center shrink-0 disabled:bg-stone-300 cursor-pointer"
                            >
                              {submittingReply ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Send className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        loading={deleting}
        title="Xóa bình luận này?"
        description={
          pendingDelete && !pendingDelete.parentId && (repliesByParent[pendingDelete.id]?.length || 0) > 0 && isAdmin
            ? `Bình luận này và ${repliesByParent[pendingDelete.id].length} phản hồi bên dưới sẽ bị xóa vĩnh viễn.`
            : 'Bình luận sẽ bị xóa vĩnh viễn khỏi mục hỏi đáp.'
        }
        confirmLabel="Xóa bình luận"
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
      />
    </section>
  );
};
