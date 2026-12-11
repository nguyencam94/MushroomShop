import React, { useState, useEffect } from 'react';
import { useAuth } from '../components/AuthProvider';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, updateDoc, serverTimestamp, collection, query, where, getDocs, addDoc, onSnapshot, deleteDoc, setDoc } from 'firebase/firestore';
import { motion } from 'motion/react';
import { UserCircle, Save, Loader2, BadgeCheck, Copy, QrCode, Search, UserPlus, Users, Check, X, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';

interface FriendRequest {
  id: string;
  fromUserId: string;
  fromUserName: string;
  fromUserPhoto: string;
  fromPersonalId: string;
  toUserId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: any;
}

interface Friend {
  uid: string;
  displayName: string;
  photoURL: string;
  personalId: string;
}

export const AccountSettings: React.FC = () => {
  const { user, profile, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [friendActionLoading, setFriendActionLoading] = useState(false);
  
  const [formData, setFormData] = useState({
    fullName: '',
    nickname: '',
    phoneNumber: '',
    address: '',
  });

  const [searchId, setSearchId] = useState('');
  const [friends, setFriends] = useState<Friend[]>([]);
  const [pendingRequests, setPendingRequests] = useState<FriendRequest[]>([]);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/');
    }
  }, [authLoading, user, navigate]);

  useEffect(() => {
    if (!user) return;

    const friendsRef = collection(db, 'users', user.uid, 'friends');
    const unsubscribeFriends = onSnapshot(
      friendsRef, 
      (snap) => {
        const friendList: Friend[] = [];
        snap.forEach(doc => {
          friendList.push(doc.data() as Friend);
        });
        setFriends(friendList);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/friends`);
      }
    );

    const requestsRef = collection(db, 'friendRequests');
    const q = query(requestsRef, where('toUserId', '==', user.uid), where('status', '==', 'pending'));
    const unsubscribeRequests = onSnapshot(
      q, 
      (snap) => {
        const requestList: FriendRequest[] = [];
        snap.forEach(doc => {
          requestList.push({ id: doc.id, ...doc.data() } as FriendRequest);
        });
        setPendingRequests(requestList);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'friendRequests');
      }
    );

    return () => {
      unsubscribeFriends();
      unsubscribeRequests();
    };
  }, [user]);

  useEffect(() => {
    if (profile) {
      setFormData({
        fullName: profile.fullName || '',
        nickname: profile.nickname || '',
        phoneNumber: profile.phoneNumber || '',
        address: profile.address || '',
      });
    }
  }, [profile]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (!user) return;
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        ...formData,
        updatedAt: serverTimestamp(),
      });
      toast.success("Đã cập nhật hồ sơ thành công!");
    } catch (error) {
      toast.error("Không thể cập nhật hồ sơ");
    } finally {
      setLoading(false);
    }
  };

  const handleSendRequest = async () => {
    if (!user || !profile || !searchId) return;
    const sId = searchId.toUpperCase().trim();
    if (sId === profile.personalId) {
      toast.error("Bạn không thể kết bạn với chính mình!");
      return;
    }

    setFriendActionLoading(true);
    try {
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('personalId', '==', sId));
      const snap = await getDocs(q);
      
      let targetUser: any = null;
      snap.forEach(doc => {
        targetUser = { uid: doc.id, ...doc.data() };
      });

      if (!targetUser) {
        toast.error("Không tìm thấy người dùng!");
        return;
      }

      if (friends.some(f => f.uid === targetUser.uid)) {
        toast.error("Hai bạn đã là bạn bè rồi!");
        return;
      }

      await addDoc(collection(db, 'friendRequests'), {
        fromUserId: user.uid,
        fromUserName: profile.nickname || user.displayName || 'Người dùng',
        fromUserPhoto: user.photoURL || '',
        fromPersonalId: profile.personalId,
        toUserId: targetUser.uid,
        status: 'pending',
        createdAt: serverTimestamp(),
      });

      toast.success("Đã gửi yêu cầu kết bạn!");
      setSearchId('');
    } catch (error) {
      toast.error("Lỗi khi gửi yêu cầu!");
    } finally {
      setFriendActionLoading(false);
    }
  };

  const handleRequestAction = async (requestId: string, action: 'accept' | 'decline') => {
    if (!user) return;
    setFriendActionLoading(true);
    try {
      const requestRef = doc(db, 'friendRequests', requestId);
      if (action === 'decline') {
        await updateDoc(requestRef, { status: 'declined' });
        toast.success("Đã từ chối!");
      } else {
        const req = pendingRequests.find(r => r.id === requestId);
        if (!req) return;
        await updateDoc(requestRef, { status: 'accepted' });
        await setDoc(doc(db, 'users', user.uid, 'friends', req.fromUserId), {
          uid: req.fromUserId,
          displayName: req.fromUserName,
          photoURL: req.fromUserPhoto,
          personalId: req.fromPersonalId,
          addedAt: serverTimestamp()
        });
        await setDoc(doc(db, 'users', req.fromUserId, 'friends', user.uid), {
          uid: user.uid,
          displayName: profile?.nickname || user.displayName || 'Người dùng',
          photoURL: user.photoURL || '',
          personalId: profile?.personalId || '',
          addedAt: serverTimestamp()
        });
        toast.success("Đã kết bạn!");
      }
    } catch (error) {
      toast.error("Lỗi khi xử lý!");
    } finally {
      setFriendActionLoading(false);
    }
  };

  const handleUnfriend = async (friendId: string) => {
    if (!user || !confirm("Hủy kết bạn?")) return;
    setFriendActionLoading(true);
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'friends', friendId));
      await deleteDoc(doc(db, 'users', friendId, 'friends', user.uid));
      toast.success("Đã hủy kết bạn");
    } catch (error) {
      toast.error("Lỗi khi hủy kết bạn");
    } finally {
      setFriendActionLoading(false);
    }
  };

  if (authLoading) return <div className="min-h-[60vh] flex items-center justify-center"><Loader2 className="w-10 h-10 animate-spin text-green-600" /></div>;
  if (!user) return null;

  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      <button onClick={() => navigate('/profile')} className="mb-6 flex items-center gap-2 text-gray-500 hover:text-black font-bold text-sm">
        <ArrowLeft className="w-4 h-4" /> Quay lại trang cá nhân
      </button>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
        <div className="space-y-6">
          <div className="flex items-center gap-2 px-2">
            <UserCircle className="w-5 h-5 text-green-600" />
            <h2 className="text-sm font-black uppercase tracking-widest text-gray-500">Thông tin cá nhân</h2>
          </div>
          
          <form onSubmit={handleUpdateProfile} className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-xl space-y-5">
            <div className="space-y-4">
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 px-1">Tên đầy đủ</label>
                <input type="text" value={formData.fullName} onChange={(e) => setFormData({...formData, fullName: e.target.value})} className="w-full h-11 bg-gray-50 rounded-xl px-4 font-bold text-sm outline-none focus:ring-2 focus:ring-green-600 transition-all border-none" />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 px-1">Biệt danh</label>
                <input type="text" value={formData.nickname} onChange={(e) => setFormData({...formData, nickname: e.target.value})} className="w-full h-11 bg-gray-50 rounded-xl px-4 font-bold text-sm outline-none focus:ring-2 focus:ring-green-600 transition-all border-none" />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 px-1">Số điện thoại</label>
                <input type="tel" value={formData.phoneNumber} onChange={(e) => setFormData({...formData, phoneNumber: e.target.value})} className="w-full h-11 bg-gray-50 rounded-xl px-4 font-bold text-sm outline-none focus:ring-2 focus:ring-green-600 transition-all border-none" />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 px-1">Địa chỉ mặc định</label>
                <textarea rows={3} value={formData.address} onChange={(e) => setFormData({...formData, address: e.target.value})} className="w-full bg-gray-50 rounded-xl p-4 font-bold text-sm outline-none focus:ring-2 focus:ring-green-600 transition-all border-none resize-none" />
              </div>
            </div>
            <button disabled={loading} className="w-full h-12 bg-black text-white rounded-xl font-black text-sm flex items-center justify-center gap-2 hover:bg-gray-800 transition-all">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Lưu thay đổi'}
            </button>
          </form>

          <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-xl flex items-center gap-6">
            <div className="p-2 bg-gray-50 rounded-2xl border border-gray-100 shrink-0">
              <QRCodeCanvas value={profile?.personalId || ''} size={100} level="M" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-gray-400">
                <QrCode className="w-3 h-3" />
                <span className="text-[9px] font-black uppercase tracking-widest">Mã QR cá nhân</span>
              </div>
              <p className="text-[11px] font-bold text-gray-600 leading-tight">Chia sẻ mã này để bạn bè nhanh chóng tìm thấy bạn.</p>
              <div className="pt-2">
                <span className="font-mono text-lg font-black text-green-600 uppercase tracking-tighter">{profile?.personalId}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-2 text-gray-400">
              <Users className="w-5 h-5" />
              <h2 className="text-sm font-black uppercase tracking-widest text-gray-500">Quản lý bạn bè</h2>
            </div>
          </div>

          <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-xl space-y-4">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input type="text" placeholder="Nhập Personal ID để tìm..." value={searchId} onChange={(e) => setSearchId(e.target.value)} className="w-full h-12 bg-gray-50 rounded-xl pl-10 pr-12 text-sm font-bold outline-none focus:ring-1 focus:ring-black border-none" />
              <button onClick={handleSendRequest} disabled={friendActionLoading || !searchId} className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 bg-black text-white rounded-lg"><UserPlus className="w-4 h-4" /></button>
            </div>

            {pendingRequests.length > 0 && (
              <div className="space-y-2">
                <p className="text-[9px] font-black text-orange-500 uppercase px-2 mb-1">Lời mời kết bạn</p>
                {pendingRequests.map(req => (
                  <div key={req.id} className="flex items-center gap-3 p-2 bg-orange-50 rounded-xl">
                    <img src={req.fromUserPhoto || `https://api.dicebear.com/7.x/avataaars/svg?seed=${req.fromUserId}`} className="w-8 h-8 rounded-full" />
                    <p className="flex-grow text-xs font-bold truncate">{req.fromUserName}</p>
                    <button onClick={() => handleRequestAction(req.id, 'accept')} className="p-1.5 bg-green-500 text-white rounded-md"><Check className="w-3 h-3" /></button>
                    <button onClick={() => handleRequestAction(req.id, 'decline')} className="p-1.5 bg-gray-200 text-gray-500 rounded-md"><X className="w-3 h-3" /></button>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 space-y-2 max-h-[16rem] overflow-y-auto custom-scrollbar pr-1">
              {friends.length === 0 ? (
                <div className="text-center py-10 opacity-30">
                  <Package className="w-8 h-8 mx-auto mb-2" />
                  <p className="text-[10px] font-black uppercase">Chưa có bạn bè</p>
                </div>
              ) : friends.map(friend => (
                <div key={friend.uid} className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl group hover:bg-gray-100 transition-all">
                  <img src={friend.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${friend.uid}`} className="w-10 h-10 rounded-full border border-white" />
                  <div className="flex-grow">
                    <p className="text-sm font-black text-gray-900 leading-none mb-1">{friend.displayName}</p>
                    <p className="text-[10px] font-mono text-gray-400 font-bold uppercase">{friend.personalId}</p>
                  </div>
                  <button onClick={() => handleUnfriend(friend.uid)} className="opacity-0 group-hover:opacity-100 p-2 text-gray-300 hover:text-red-500 transition-all">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const Package = (props: any) => (<svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16.5 9.4 7.5 4.21"/><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.29 7 12 12s0 0 0 0 8.71-5 8.71-5"/><line x1="12" y1="22" x2="12" y2="12"/></svg>)
