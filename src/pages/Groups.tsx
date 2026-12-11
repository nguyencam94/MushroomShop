import React, { useState, useEffect } from 'react';
import { useAuth } from '../components/AuthProvider';
import { useNavigate } from 'react-router-dom';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, onSnapshot, addDoc, serverTimestamp, setDoc, doc, deleteDoc, getDocs, where } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { Users, Plus, ChevronRight, Search, X, Loader2, UserPlus, Heart, MessageSquare, ShieldCheck, UserCircle, Check } from 'lucide-react';
import toast from 'react-hot-toast';

interface Group {
  id: string;
  name: string;
  description: string;
  creator_id: string;
  memberCount: number;
  memberIds: string[];
  created_at: any;
  status: 'OPENING' | 'CLOSED' | 'DONE';
}

interface Friend {
  uid: string;
  displayName: string;
  photoURL: string;
  personalId: string;
}

export const Groups: React.FC = () => {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [myFriends, setMyFriends] = useState<Friend[]>([]);
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);

  useEffect(() => {
    if (!user) {
      setGroups([]);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, 'groups'), 
      where('memberIds', 'array-contains', user.uid)
    );
    const unsubscribe = onSnapshot(
      q, 
      (snap) => {
        const groupList: Group[] = [];
        snap.forEach(doc => {
          groupList.push({ id: doc.id, ...doc.data() } as Group);
        });
        setGroups(groupList);
        setLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'groups');
        setLoading(false);
      }
    );

    let unsubscribeFriends: (() => void) | undefined;
    if (user) {
      const friendsRef = collection(db, 'users', user.uid, 'friends');
      unsubscribeFriends = onSnapshot(
        friendsRef, 
        (snap) => {
          const friendList: Friend[] = [];
          snap.forEach(doc => {
            friendList.push(doc.data() as Friend);
          });
          setMyFriends(friendList);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/friends`);
        }
      );
    }

    return () => {
      unsubscribe();
      if (unsubscribeFriends) unsubscribeFriends();
    };
  }, [user]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !newGroupName.trim()) return;

    setLoading(true);
    try {
      // 1. Create group document
      const memberIds = [user.uid, ...selectedFriends];
      const groupRef = await addDoc(collection(db, 'groups'), {
        name: newGroupName,
        description: newGroupDesc,
        creator_id: user.uid,
        memberCount: memberIds.length,
        memberIds: memberIds,
        created_at: serverTimestamp(),
        status: 'OPENING'
      });

      // 2. Add creator as leader
      await setDoc(doc(db, 'groups', groupRef.id, 'members', user.uid), {
        user_id: user.uid,
        displayName: profile.nickname || user.displayName || 'Trưởng nhóm',
        photoURL: user.photoURL || '',
        role: 'LEADER',
        joined_at: serverTimestamp()
      });

      // 3. Add selected friends
      for (const friendId of selectedFriends) {
        const friend = myFriends.find(f => f.uid === friendId);
        if (friend) {
          await setDoc(doc(db, 'groups', groupRef.id, 'members', friendId), {
            user_id: friendId,
            displayName: friend.displayName,
            photoURL: friend.photoURL,
            role: 'MEMBER',
            joined_at: serverTimestamp()
          });
        }
      }

      toast.success(`Đã tạo nhóm "${newGroupName}" thành công!`);
      setShowCreateModal(false);
      setNewGroupName('');
      setNewGroupDesc('');
      setSelectedFriends([]);
    } catch (error) {
      console.error("Error creating group:", error);
      toast.error("Không thể tạo nhóm");
    } finally {
      setLoading(false);
    }
  };

  const toggleFriendSelection = (uid: string) => {
    setSelectedFriends(prev => 
      prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]
    );
  };

  return (
    <div className="max-w-6xl mx-auto py-6 sm:py-12 px-4">
      <header className="mb-6 sm:mb-12 flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6">
        <div className="space-y-1 sm:space-y-2">
          <div className="flex items-center gap-2 sm:gap-3 text-green-600">
            <Users className="w-6 h-6 sm:w-8 sm:h-8" />
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-gray-900">Mua Chung</h1>
          </div>
          <p className="text-gray-500 font-medium text-sm sm:text-lg">Kết nối bạn bè, mua sắm tiết kiệm.</p>
        </div>
        
        <button 
          onClick={() => setShowCreateModal(true)}
          className="h-12 sm:h-14 px-6 sm:px-8 bg-black text-white rounded-xl sm:rounded-2xl font-black flex items-center gap-2 sm:gap-3 hover:bg-gray-800 transition-all active:scale-95 shadow-xl shadow-gray-200 text-sm sm:text-base"
        >
          <Plus className="w-5 h-5 sm:w-6 sm:h-6" /> Tạo nhóm mới
        </button>
      </header>

      {loading && groups.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20">
          <Loader2 className="w-10 h-10 sm:w-12 sm:h-12 text-green-600 animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          <AnimatePresence mode="popLayout">
            {groups.map((group, index) => (
              <motion.div
                key={group.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="group bg-white p-4 sm:p-6 rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-lg shadow-gray-100/50 hover:shadow-2xl hover:shadow-green-100/30 transition-all cursor-pointer relative overflow-hidden flex flex-col h-full"
              >
                <div className="absolute top-0 right-0 w-24 h-24 sm:w-32 sm:h-32 bg-green-50 -mr-12 -mt-12 sm:-mr-16 sm:-mt-16 rounded-full group-hover:scale-150 transition-transform duration-500" />
                
                <div className="relative space-y-3 sm:space-y-4 flex-grow">
                  <div className="flex items-start justify-between">
                    <div className="w-10 h-10 sm:w-14 sm:h-14 bg-green-100 rounded-xl sm:rounded-2xl flex items-center justify-center text-green-600">
                      <Users className="w-5 h-5 sm:w-8 sm:h-8" />
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {group.creator_id === user?.uid && (
                        <span className="bg-blue-50 text-blue-600 text-[8px] sm:text-[10px] font-black uppercase px-2 sm:px-3 py-0.5 sm:py-1 rounded-full border border-blue-100 flex items-center gap-1">
                          <ShieldCheck className="w-2.5 h-2.5 sm:w-3 sm:h-3" /> Trưởng nhóm
                        </span>
                      )}
                      <span className={`text-[8px] sm:text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                        group.status === 'OPENING' ? 'bg-orange-50 text-orange-600 border-orange-100' :
                        group.status === 'CLOSED' ? 'bg-gray-50 text-gray-600 border-gray-100' :
                        'bg-green-50 text-green-600 border-green-100'
                      }`}>
                        {group.status === 'OPENING' ? 'Đang mở' : 
                         group.status === 'CLOSED' ? 'Đã đóng' : 'Hoàn thành'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-base sm:text-xl font-black text-gray-900 group-hover:text-green-600 transition-colors line-clamp-1">{group.name}</h3>
                    <p className="text-gray-500 text-[10px] sm:text-sm font-medium mt-0.5 sm:mt-1 line-clamp-2 leading-relaxed h-8 sm:h-10">
                      {group.description || "Nhóm đặt chung nấm sò sạch."}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 sm:gap-4 py-2 sm:py-4 border-t border-dashed border-gray-100">
                    <div className="flex -space-x-2 sm:-space-x-3">
                      {[1, 2, 3].map((_, i) => (
                        <div key={i} className="w-6 h-6 sm:w-8 sm:h-8 rounded-full border-2 border-white bg-gray-200 flex items-center justify-center text-[8px] sm:text-[10px] font-bold text-gray-400 overflow-hidden">
                          <UserCircle className="w-full h-full" />
                        </div>
                      ))}
                      {group.memberCount > 3 && (
                        <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-full border-2 border-white bg-gray-100 flex items-center justify-center text-[8px] sm:text-[10px] font-black text-gray-500">
                          +{group.memberCount - 3}
                        </div>
                      )}
                    </div>
                    <span className="text-[9px] sm:text-xs font-bold text-gray-400 uppercase tracking-widest">{group.memberCount} TV</span>
                  </div>
                </div>

                <div className="relative mt-auto pt-2 sm:pt-4">
                  <button 
                    onClick={() => navigate(`/groups/${group.id}`)}
                    className="w-full h-10 sm:h-12 bg-gray-50 group-hover:bg-green-600 group-hover:text-white rounded-lg sm:rounded-xl font-black text-[11px] sm:text-sm flex items-center justify-center gap-2 transition-all"
                  >
                    Vào nhóm <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {groups.length === 0 && !loading && (
        <div className="text-center py-20 space-y-6 bg-white rounded-[3rem] border-2 border-dashed border-gray-100">
          <div className="w-24 h-24 bg-gray-50 rounded-full flex items-center justify-center mx-auto text-gray-300">
            <Users className="w-12 h-12" />
          </div>
          <div className="space-y-2">
            <h3 className="text-2xl font-black text-gray-900 tracking-tight">Chưa có nhóm mua chung nào</h3>
            <p className="text-gray-500 font-medium">Hãy là người đầu tiên tạo nhóm để kết nối mọi người nhé!</p>
          </div>
          <button 
            onClick={() => setShowCreateModal(true)}
            className="h-12 px-6 bg-black text-white rounded-xl font-black flex items-center gap-2 mx-auto"
          >
            <Plus className="w-5 h-5" /> Tạo nhóm ngay
          </button>
        </div>
      )}

      {/* Create Modal */}
      <AnimatePresence>
        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowCreateModal(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-xl bg-white rounded-[3rem] shadow-2xl overflow-hidden"
            >
              <div className="p-8 pb-0 flex items-center justify-between">
                <div className="space-y-1">
                  <h2 className="text-2xl font-black text-gray-900 tracking-tight">Tạo nhóm mua chung</h2>
                  <p className="text-gray-500 text-sm font-medium">Chia sẻ niềm vui mua sắm cùng bạn bè.</p>
                </div>
                <button onClick={() => setShowCreateModal(false)} className="p-3 bg-gray-50 rounded-2xl hover:bg-gray-100 transition-colors">
                  <X className="w-6 h-6" />
                </button>
              </div>

              <form onSubmit={handleCreateGroup} className="p-8 space-y-6">
                <div className="space-y-2">
                  <label className="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Tên nhóm</label>
                  <input 
                    type="text" 
                    required
                    placeholder="Ví dụ: Nhóm hàng xóm chung cư A"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    className="w-full h-14 bg-gray-50 border-none rounded-2xl px-6 focus:ring-2 focus:ring-black transition-all outline-none font-bold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Mô tả (Không bắt buộc)</label>
                  <textarea 
                    placeholder="Chúng mình cùng mua rau củ tươi sạch mỗi tuần nhé..."
                    value={newGroupDesc}
                    onChange={(e) => setNewGroupDesc(e.target.value)}
                    rows={3}
                    className="w-full bg-gray-50 border-none rounded-2xl p-6 focus:ring-2 focus:ring-black transition-all outline-none font-bold resize-none"
                  />
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between px-1">
                    <label className="text-xs font-black uppercase tracking-widest text-gray-400">Mời bạn bè ({selectedFriends.length})</label>
                    <span className="text-[10px] font-bold text-gray-300">Nhấn để chọn</span>
                  </div>
                  
                  <div className="bg-gray-50 rounded-[2rem] p-4 max-h-[12rem] overflow-y-auto scrollbar-hide space-y-1 border border-gray-100">
                    {myFriends.length === 0 ? (
                      <div className="text-center py-6 space-y-2">
                        <UserCircle className="w-8 h-8 text-gray-300 mx-auto" />
                        <p className="text-xs font-bold text-gray-400">Bạn chưa có bạn bè để mời</p>
                        <p className="text-[10px] text-gray-300">Hãy thêm bạn bè bằng mã Personal ID trước nhé!</p>
                      </div>
                    ) : (
                      myFriends.map(friend => (
                        <button
                          key={friend.uid}
                          type="button"
                          onClick={() => toggleFriendSelection(friend.uid)}
                          className={`w-full p-3 rounded-xl flex items-center gap-3 transition-all ${
                            selectedFriends.includes(friend.uid) 
                              ? 'bg-black text-white shadow-lg' 
                              : 'hover:bg-white hover:shadow-sm text-gray-700'
                          }`}
                        >
                          <img src={friend.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${friend.uid}`} className="w-8 h-8 rounded-full border border-gray-100" />
                          <div className="flex-grow text-left">
                            <p className="text-xs font-bold leading-none">{friend.displayName}</p>
                            <p className={`text-[9px] font-mono mt-0.5 uppercase ${selectedFriends.includes(friend.uid) ? 'text-gray-400' : 'text-gray-400'}`}>
                              {friend.personalId}
                            </p>
                          </div>
                          {selectedFriends.includes(friend.uid) && <Check className="w-4 h-4" />}
                        </button>
                      ))
                    )}
                  </div>
                </div>

                <div className="pt-4">
                  <button 
                    type="submit"
                    disabled={loading || !newGroupName.trim()}
                    className="w-full h-16 bg-green-600 text-white rounded-2xl font-black text-lg flex items-center justify-center gap-3 hover:bg-green-700 transition-all shadow-xl shadow-green-100 disabled:bg-gray-200"
                  >
                    {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : "Xác nhận tạo nhóm"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
