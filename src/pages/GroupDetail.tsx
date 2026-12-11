import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../components/AuthProvider';
import { db } from '../lib/firebase';
import { doc, onSnapshot, collection, query, orderBy, serverTimestamp, addDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { Users, MessageSquare, ArrowLeft, Send, Loader2, Info, ShoppingBag, Plus, Minus, Trash2, CheckCircle2, ChevronRight, Package, X, MapPin, Notebook, Phone } from 'lucide-react';
import toast from 'react-hot-toast';
import { formatCurrency } from '../lib/utils';

interface Group {
  id: string;
  name: string;
  description: string;
  creator_id: string;
  memberIds: string[];
  created_at: any;
  status: 'OPENING' | 'CLOSED' | 'DONE';
}

interface Member {
  user_id: string;
  displayName: string;
  photoURL: string;
  role: 'LEADER' | 'MEMBER';
  joined_at: any;
}

interface ChatMessage {
  id: string;
  sender_id: string;
  senderName: string;
  senderPhoto: string;
  content: string;
  type?: 'text' | 'product_share' | 'order_start';
  productData?: {
    id: string;
    name: string;
    price: number;
    imageUrl: string;
  };
  sent_at: any;
}

interface GroupOrder {
  id: string;
  group_id: string;
  user_id: string;
  quantity: number;
  total_price: number;
  payment_status: 'PENDING' | 'PAID';
  displayName: string;
  photoURL: string;
  created_at: any;
}

export const GroupDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  
  const [group, setGroup] = useState<Group | null>(null);
  const [product, setProduct] = useState<any>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [orders, setOrders] = useState<GroupOrder[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [processingOrder, setProcessingOrder] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'chat' | 'orders'>('chat');
  const [finalizingOrder, setFinalizingOrder] = useState<string | null>(null);
  const [finalizeData, setFinalizeData] = useState({
    address: '',
    notes: '',
    phone: '',
    backupPhone: ''
  });

  useEffect(() => {
    if (!id) return;

    const groupRef = doc(db, 'groups', id);
    const unsubscribeGroup = onSnapshot(groupRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data() as any;
        setGroup({ id: snap.id, ...data } as Group);
        
        // Fetch product info if it exists
        if (data.product_id) {
          const productRef = doc(db, 'products', data.product_id);
          onSnapshot(productRef, (pSnap) => {
            if (pSnap.exists()) {
              setProduct({ id: pSnap.id, ...pSnap.data() });
            }
          }, (err) => console.error("Product listener error:", err));
        }
      } else {
        toast.error("Không tìm thấy nhóm");
        navigate('/groups');
      }
      setLoading(false);
    }, (error) => {
      console.error("Group listener error:", error);
      toast.error("Bạn không có quyền truy cập nội dung này");
      navigate('/groups');
      setLoading(false);
    });

    const membersRef = collection(db, 'groups', id, 'members');
    const unsubscribeMembers = onSnapshot(membersRef, (snap) => {
      const memberList: Member[] = [];
      snap.forEach(doc => {
        memberList.push(doc.data() as Member);
      });
      setMembers(memberList.sort((a, b) => (a.role === 'LEADER' ? -1 : 1)));
    }, (error) => console.error("Members error:", error));

    const ordersRef = collection(db, 'groups', id, 'orders');
    const unsubscribeOrders = onSnapshot(ordersRef, (snap) => {
      const orderList: GroupOrder[] = [];
      snap.forEach(doc => {
        orderList.push({ id: doc.id, ...doc.data() } as GroupOrder);
      });
      setOrders(orderList);
    }, (error) => console.error("Orders error:", error));

    const chatRef = collection(db, 'groups', id, 'messages');
    const q = query(chatRef, orderBy('sent_at', 'asc'));
    const unsubscribeChat = onSnapshot(q, (snap) => {
      const msgList: ChatMessage[] = [];
      snap.forEach(doc => {
        msgList.push({ id: doc.id, ...doc.data() } as ChatMessage);
      });
      setMessages(msgList);
    }, (error) => console.error("Chat error:", error));

    return () => {
      unsubscribeGroup();
      unsubscribeMembers();
      unsubscribeOrders();
      unsubscribeChat();
    };
  }, [id, navigate]);

  const handleStartOrder = async (productData: any) => {
    if (!user || !id || !profile) return;
    setProcessingOrder('starting');
    try {
      // In this individual style, starting an order means updating the group product_id
      // and signaling everyone that we are buying this.
      await updateDoc(doc(db, 'groups', id), {
        product_id: productData.id,
        status: 'OPENING'
      });

      await addDoc(collection(db, 'groups', id, 'messages'), {
        sender_id: user.uid,
        senderName: profile.nickname || user.displayName || 'Thành viên',
        senderPhoto: user.photoURL || '',
        content: `🚀 Mình đề xuất gom đơn cho "${productData.name}". Mọi người cùng vào đặt số lượng nhé!`,
        type: 'order_start',
        productData: productData,
        sent_at: serverTimestamp()
      });

      toast.success("Đã đề xuất sản phẩm gom đơn!");
    } catch (error) {
       toast.error("Không thể đề xuất đơn");
    } finally {
      setProcessingOrder(null);
    }
  };

  const handleUpdateQuantity = async (delta: number) => {
    if (!user || !id || !profile || !group) return;
    if (group.status !== 'OPENING') {
      toast.error("Nhóm đã đóng hoặc hoàn thành");
      return;
    }

    setProcessingOrder('updating_my_order');
    try {
      const myOrder = orders.find(o => o.user_id === user.uid);
      
      if (myOrder) {
        const newQty = myOrder.quantity + delta;
        if (newQty <= 0) {
          await deleteDoc(doc(db, 'groups', id, 'orders', myOrder.id));
        } else {
          await updateDoc(doc(db, 'groups', id, 'orders', myOrder.id), {
            quantity: newQty,
            total_price: newQty * 1000 // In a real app we'd get product price
          });
        }
      } else if (delta > 0) {
        await addDoc(collection(db, 'groups', id, 'orders'), {
          group_id: id,
          user_id: user.uid,
          displayName: profile.nickname || user.displayName || 'Thành viên',
          photoURL: user.photoURL || '',
          quantity: delta,
          total_price: delta * 1000,
          payment_status: 'PENDING',
          created_at: serverTimestamp()
        });
      }
    } catch (error) {
      toast.error("Lỗi cập nhật số lượng");
    } finally {
      setProcessingOrder(null);
    }
  };

  const handleCloseGroup = async () => {
    if (!user || !id || group?.creator_id !== user.uid) return;
    try {
      await updateDoc(doc(db, 'groups', id), { status: 'CLOSED' });
      toast.success("Đã chốt danh sách gom đơn!");
    } catch (error) {
      toast.error("Không thể chốt đơn");
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !id || !newMessage.trim()) return;

    setSending(true);
    try {
      await addDoc(collection(db, 'groups', id, 'messages'), {
        sender_id: user.uid,
        senderName: profile?.nickname || user.displayName || 'Thành viên',
        senderPhoto: user.photoURL || '',
        content: newMessage,
        sent_at: serverTimestamp()
      });
      setNewMessage('');
    } catch (error) {
      toast.error("Không thể gửi tin nhắn");
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-green-600" />
      </div>
    );
  }

  if (!group) return null;

  return (
    <div className="max-w-6xl mx-auto py-4 sm:py-8 px-4">
      <button 
        onClick={() => navigate('/groups')}
        className="flex items-center gap-2 text-gray-500 hover:text-black font-bold mb-4 sm:mb-8 transition-colors text-sm"
      >
        <ArrowLeft className="w-4 h-4" /> Quay lại danh sách
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 sm:gap-8">
        {/* Left: Info & Members */}
        <div className="lg:col-span-1 space-y-4 sm:space-y-6">
          <div className="bg-white p-4 sm:p-6 rounded-3xl sm:rounded-[2rem] border border-gray-100 shadow-xl shadow-gray-100/50 space-y-4 sm:space-y-6">
            <div className="w-12 h-12 sm:w-16 sm:h-16 bg-green-100 rounded-2xl flex items-center justify-center text-green-600">
              <Users className="w-6 h-6 sm:w-10 sm:h-10" />
            </div>
            
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-gray-900 leading-tight">{group.name}</h1>
              <p className="text-gray-500 text-xs sm:text-sm font-medium mt-1 sm:mt-2 leading-relaxed">
                {group.description || "Nhóm đặt chung nấm sò sạch."}
              </p>
            </div>

            <div className="pt-3 sm:pt-4 border-t border-dashed border-gray-100">
              <div className="flex items-center justify-between mb-2 sm:mb-4">
                <span className="text-[8px] sm:text-[10px] font-black uppercase text-gray-400 tracking-widest">Thành viên ({members.length})</span>
              </div>
              <div className="flex flex-wrap sm:flex-col gap-2 sm:space-y-3">
                      {members.map(member => (
                        <div key={member.user_id} className="flex items-center gap-2 sm:gap-3">
                          <img 
                            src={member.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${member.user_id}`} 
                            className="w-6 h-6 sm:w-8 sm:h-8 rounded-full border border-gray-100 shadow-sm"
                          />
                          <div className="flex-grow min-w-0 hidden sm:block">
                            <p className="text-xs font-bold text-gray-900 truncate">{member.displayName}</p>
                            {member.role === 'LEADER' && (
                              <p className="text-[8px] font-black uppercase text-blue-600">Trưởng nhóm</p>
                            )}
                          </div>
                        </div>
                      ))}
              </div>
            </div>
          </div>

          <div className="bg-green-600 p-4 sm:p-6 rounded-3xl sm:rounded-[2rem] text-white space-y-2 sm:space-y-4 shadow-xl shadow-green-100 hidden sm:block">
            <div className="p-2 sm:p-3 bg-white/20 rounded-xl w-fit">
              <ShoppingBag className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <h3 className="font-black text-base sm:text-lg">Gom đơn tiết kiệm</h3>
            <p className="text-green-50 text-[10px] sm:text-xs font-medium leading-relaxed">
              Thảo luận với mọi người để cùng nhau đặt hàng. Càng đông thành viên, phí vận chuyển càng rẻ!
            </p>
          </div>
        </div>

        {/* Middle: Chat & Orders Tabs */}
        <div className="lg:col-span-3 flex flex-col h-[60vh] sm:h-[70vh] bg-white rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-xl shadow-gray-100/50 overflow-hidden">
          <header className="px-4 sm:px-6 bg-gray-50/50 border-b border-gray-100 shrink-0">
            <div className="flex">
              <button 
                onClick={() => setActiveTab('chat')}
                className={`flex items-center gap-1 sm:gap-2 py-4 sm:py-6 px-3 sm:px-4 border-b-2 transition-all relative ${
                  activeTab === 'chat' ? 'border-green-600 text-green-600' : 'border-transparent text-gray-400 hover:text-gray-600'
                }`}
              >
                <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="text-[10px] sm:text-sm font-black uppercase tracking-tight">Thảo luận</span>
                {messages.length > 0 && activeTab !== 'chat' && (
                  <span className="absolute top-3 sm:top-4 right-1 w-1.5 h-1.5 sm:w-2 sm:h-2 bg-red-500 rounded-full" />
                )}
              </button>
              
              <button 
                onClick={() => setActiveTab('orders')}
                className={`flex items-center gap-1 sm:gap-2 py-4 sm:py-6 px-3 sm:px-4 border-b-2 transition-all relative ${
                  activeTab === 'orders' ? 'border-green-600 text-green-600' : 'border-transparent text-gray-400 hover:text-gray-600'
                }`}
              >
                <Package className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="text-[10px] sm:text-sm font-black uppercase tracking-tight">Đơn gom chung</span>
                {orders.filter(o => o.status === 'ordering').length > 0 && (
                  <span className="ml-1 sm:ml-2 px-1.5 sm:px-2 py-0.5 bg-green-100 text-green-700 text-[8px] sm:text-[10px] font-black rounded-full">
                    {orders.filter(o => o.status === 'ordering').length}
                  </span>
                )}
              </button>
            </div>
          </header>

          <div className="flex-grow overflow-hidden flex flex-col relative">
            <AnimatePresence mode="wait">
              {activeTab === 'chat' ? (
                <motion.div 
                  key="chat-tab"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  className="flex-grow overflow-y-auto p-4 sm:p-6 space-y-4 custom-scrollbar flex flex-col"
                >
                  <div className="flex-grow space-y-4 mb-4">
                    {messages.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center opacity-40 grayscale py-10 sm:py-20">
                        <MessageSquare className="w-12 h-12 sm:w-16 sm:h-16 mb-4" />
                        <p className="font-black text-xs sm:text-sm">Chưa có thảo luận nào</p>
                        <p className="text-[10px] sm:text-xs font-medium max-w-[200px] mt-2">Duyệt trang chủ và chia sẻ sản phẩm vào đây nhé!</p>
                      </div>
                    ) : (
                      messages.map((msg) => {
                        const isMe = msg.sender_id === user?.uid;
                        return (
                          <motion.div
                            key={msg.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={`flex ${isMe ? 'justify-end' : 'justify-start'} items-end gap-2 sm:gap-3`}
                          >
                            {!isMe && (
                              <img src={msg.senderPhoto || `https://api.dicebear.com/7.x/avataaars/svg?seed=${msg.sender_id}`} className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl border-2 border-white shadow-sm mb-1" />
                            )}
                            <div className={`max-w-[85%] sm:max-w-[70%] space-y-1 ${isMe ? 'text-right' : 'text-left'}`}>
                              {!isMe && <p className="text-[8px] sm:text-[9px] font-black text-gray-400 uppercase tracking-widest pl-1">{msg.senderName}</p>}
                              <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-[1.5rem] text-xs sm:text-sm font-medium shadow-sm space-y-3 ${
                                isMe ? 'bg-black text-white rounded-br-none' : 'bg-gray-100 text-gray-900 rounded-bl-none border border-gray-200'
                              }`}>
                                <p>{msg.content}</p>
                                
                                {msg.type === 'product_share' && msg.productData && (
                                  <>
                                    <div 
                                      onClick={() => navigate(`/product/${msg.productData?.id}`)}
                                      className={`flex flex-col sm:flex-row gap-3 sm:gap-4 p-2 sm:p-3 rounded-xl sm:rounded-2xl cursor-pointer transition-all border ${
                                        isMe ? 'bg-white/10 border-white/20 hover:bg-white/20' : 'bg-white border-gray-200 hover:border-green-200 hover:shadow-md'
                                      }`}
                                    >
                                      <img src={msg.productData.imageUrl} className="w-full sm:w-16 aspect-video sm:aspect-square rounded-lg sm:rounded-xl object-cover shrink-0" referrerPolicy="no-referrer" />
                                      <div className="flex-grow min-w-0 pr-2">
                                        <p className={`text-[10px] sm:text-xs font-black line-clamp-1 ${isMe ? 'text-white' : 'text-gray-900'}`}>{msg.productData.name}</p>
                                        <p className={`text-xs sm:text-sm font-bold mt-1 ${isMe ? 'text-green-400' : 'text-green-600'}`}>{formatCurrency(msg.productData.price)}</p>
                                        <p className={`text-[8px] sm:text-[9px] font-black uppercase tracking-widest mt-1.5 sm:mt-2 flex items-center gap-1 ${isMe ? 'text-white/40' : 'text-gray-400'}`}>
                                          <ShoppingBag className="w-2.5 h-2.5" /> Xem chi tiết
                                        </p>
                                      </div>
                                    </div>
                                    <div className="pt-1">
                                       <button
                                        onClick={() => handleStartOrder(msg.productData)}
                                        disabled={!!processingOrder}
                                        className={`w-full h-9 sm:h-10 rounded-xl font-black text-[10px] sm:text-xs flex items-center justify-center gap-2 transition-all ${
                                          isMe ? 'bg-white text-black hover:bg-gray-100' : 'bg-green-600 text-white hover:bg-green-700'
                                        }`}
                                      >
                                        {processingOrder === 'starting' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><Plus className="w-3.5 h-3.5" /> Bắt đầu gom đơn</>}
                                      </button>
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          </motion.div>
                        );
                      })
                    )}
                  </div>

                  <form onSubmit={handleSendMessage} className="sticky bottom-0 bg-white pt-2 pb-2 shrink-0">
                    <div className="relative">
                      <input 
                        type="text" 
                        placeholder="Nhập tin nhắn..." 
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        className="w-full h-11 sm:h-14 bg-gray-50 border-none rounded-2xl pl-5 pr-14 focus:ring-2 focus:ring-green-600 transition-all outline-none font-bold text-xs sm:text-sm placeholder:text-gray-300"
                      />
                      <button 
                        type="submit"
                        disabled={sending || !newMessage.trim()}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2.5 sm:p-3 bg-green-600 text-white rounded-xl hover:bg-green-700 transition-all shadow-lg shadow-green-100 disabled:bg-gray-200"
                      >
                        {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 sm:w-5 sm:h-5" />}
                      </button>
                    </div>
                  </form>
                </motion.div>
              ) : (
                <motion.div 
                  key="orders-tab"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  className="flex-grow overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-6 custom-scrollbar"
                >
                  {orders.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center opacity-40 grayscale py-10 sm:py-20">
                      <ShoppingBag className="w-12 h-12 sm:w-16 sm:h-16 mb-4" />
                      <p className="font-black text-xs sm:text-sm">Chưa có ai đặt hàng</p>
                      <p className="text-[10px] sm:text-xs font-medium max-w-[200px] mt-2">Dùng nút + ở dưới để đặt số lượng nhé!</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Summary for Leader */}
                      {group.creator_id === user?.uid && (
                        <div className="p-6 bg-black text-white rounded-[2rem] shadow-xl">
                          <h3 className="text-lg font-black mb-4">Tổng kết đợt gom đơn</h3>
                          <div className="grid grid-cols-2 gap-4">
                            <div className="bg-white/10 p-4 rounded-2xl">
                              <p className="text-[10px] font-black uppercase opacity-50">Tổng số lượng</p>
                              <p className="text-2xl font-black">{orders.reduce((acc, curr) => acc + curr.quantity, 0)}</p>
                            </div>
                            <div className="bg-white/10 p-4 rounded-2xl">
                              <p className="text-[10px] font-black uppercase opacity-50">Thành viên tham gia</p>
                              <p className="text-2xl font-black">{orders.length}</p>
                            </div>
                          </div>
                          {group.status === 'OPENING' && (
                             <button
                              onClick={handleCloseGroup}
                              className="w-full mt-6 h-12 bg-green-600 rounded-xl font-black uppercase tracking-widest text-xs hover:bg-green-700 transition-all"
                            >
                              Chốt danh sách & Khóa order
                            </button>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {orders.map(order => (
                          <div 
                            key={order.id} 
                            onClick={() => navigate(`/groups/${id}/orders/${order.id}`)}
                            className="p-4 bg-white border border-gray-100 rounded-3xl flex items-center justify-between cursor-pointer hover:border-green-200 hover:shadow-md transition-all group"
                          >
                            <div className="flex items-center gap-3">
                              <img src={order.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${order.user_id}`} className="w-10 h-10 rounded-full border border-gray-100" />
                              <div>
                                <p className="text-sm font-black group-hover:text-green-600 transition-colors">{order.displayName}</p>
                                <p className="text-xs font-bold text-green-600">{order.quantity} sản phẩm</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className={`px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest ${
                                order.payment_status === 'PAID' ? 'bg-green-100 text-green-600' : 'bg-orange-100 text-orange-600'
                              }`}>
                                {order.payment_status === 'PAID' ? 'Đã nộp tiền' : 'Chưa nộp tiền'}
                              </div>
                              <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-green-600 transition-colors" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Order Controls for Logged in User */}
                  <div className="sticky bottom-0 bg-white/80 backdrop-blur-md pt-4 pb-2">
                    <div className="p-6 bg-gray-900 rounded-[2rem] text-white flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-black uppercase opacity-50">Đơn hàng của bạn</p>
                        <p className="text-2xl font-black">
                          {orders.find(o => o.user_id === user?.uid)?.quantity || 0} SP
                        </p>
                      </div>
                      <div className="flex items-center gap-3 bg-white/10 p-2 rounded-2xl">
                        <button 
                          onClick={() => handleUpdateQuantity(-1)}
                          disabled={group.status !== 'OPENING'}
                          className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center hover:bg-white/20 disabled:opacity-30"
                        >
                          <Minus className="w-5 h-5" />
                        </button>
                        <button 
                          onClick={() => handleUpdateQuantity(1)}
                          disabled={group.status !== 'OPENING'}
                          className="w-10 h-10 rounded-xl bg-green-600 flex items-center justify-center hover:bg-green-700 shadow-lg shadow-green-900/20 disabled:bg-gray-700 disabled:opacity-50"
                        >
                          <Plus className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Order Detail Modal */}
    </div>
  );
};
