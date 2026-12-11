import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../components/AuthProvider';
import { db } from '../lib/firebase';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { motion } from 'motion/react';
import { ArrowLeft, Package, MapPin, Notebook, Users, CreditCard, CheckCircle2, ShoppingBag, Loader2, Calendar, Phone } from 'lucide-react';
import { formatCurrency } from '../lib/utils';
import toast from 'react-hot-toast';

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

export const GroupOrderDetail: React.FC = () => {
  const { groupId, orderId } = useParams<{ groupId: string; orderId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [order, setOrder] = useState<GroupOrder | null>(null);
  const [group, setGroup] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (!groupId || !orderId) return;

    const orderRef = doc(db, 'groups', groupId, 'orders', orderId);
    const groupRef = doc(db, 'groups', groupId);

    const unsubscribeOrder = onSnapshot(orderRef, (snap) => {
      if (snap.exists()) {
        setOrder({ id: snap.id, ...snap.data() } as GroupOrder);
      } else {
        toast.error("Không tìm thấy đơn hàng");
        navigate(`/groups/${groupId}`);
      }
      setLoading(false);
    }, (err) => {
      console.error("Order listener error:", err);
      toast.error("Bạn không có quyền xem đơn hàng này");
      navigate(`/groups/${groupId}`);
    });

    const unsubscribeGroup = onSnapshot(groupRef, (snap) => {
      if (snap.exists()) {
        setGroup({ id: snap.id, ...snap.data() });
      }
    }, (err) => console.error("Group listener error:", err));

    return () => {
      unsubscribeOrder();
      unsubscribeGroup();
    };
  }, [groupId, orderId, navigate]);

  const handleTogglePayment = async () => {
    if (!groupId || !orderId || !order || !group) return;
    if (group.creator_id !== user?.uid) {
      toast.error("Chỉ trưởng nhóm mới có quyền xác nhận thanh toán");
      return;
    }

    setUpdating(true);
    try {
      await updateDoc(doc(db, 'groups', groupId, 'orders', orderId), {
        payment_status: order.payment_status === 'PAID' ? 'PENDING' : 'PAID'
      });
      toast.success("Đã cập nhật trạng thái thanh toán!");
    } catch (error) {
      toast.error("Lỗi cập nhật thanh toán");
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-green-600" />
      </div>
    );
  }

  if (!order) return null;

  const isLeader = group?.creator_id === user?.uid;

  return (
    <div className="max-w-4xl mx-auto py-4 sm:py-8 px-4">
      <button 
        onClick={() => navigate(`/groups/${groupId}`)}
        className="flex items-center gap-2 text-gray-500 hover:text-black font-bold mb-4 sm:mb-8 transition-colors text-sm"
      >
        <ArrowLeft className="w-4 h-4" /> Quay lại nhóm
      </button>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
        <div className="md:col-span-2 space-y-4 sm:space-y-6">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-xl shadow-gray-100/50 overflow-hidden"
          >
            <div className="bg-black p-6 sm:p-8 text-white relative">
              <div className="flex items-start justify-between relative z-10">
                <div>
                  <p className="text-gray-400 text-[10px] font-black uppercase tracking-widest mb-1 sm:mb-2">Chi tiết đơn cá nhân</p>
                  <h1 className="text-xl sm:text-3xl font-black leading-tight">Đơn của {order.displayName}</h1>
                  <div className="flex items-center gap-2 mt-3 sm:mt-4 text-gray-400 text-[10px] sm:text-sm font-medium">
                    <Calendar className="w-3.5 h-3.5" /> 
                    <span>Ngày đặt: {order.created_at?.toDate ? order.created_at.toDate().toLocaleString('vi-VN') : 'N/A'}</span>
                  </div>
                </div>
                <div className="bg-white/10 p-2.5 sm:p-4 rounded-2xl sm:rounded-3xl backdrop-blur-md border border-white/10 shrink-0">
                  <CreditCard className="w-6 h-6 sm:w-10 sm:h-10" />
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-8 space-y-6 sm:space-y-8">
              <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-2xl border border-gray-100">
                <img src={order.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${order.user_id}`} className="w-16 h-16 rounded-2xl border border-gray-100 shadow-sm" />
                <div>
                  <p className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Thành viên</p>
                  <h2 className="text-lg font-black text-gray-900">{order.displayName}</h2>
                  <p className="text-xs font-bold text-green-600">Số lượng: {order.quantity} SP</p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-white border border-gray-100 rounded-2xl shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center"><CreditCard className="w-5 h-5 text-orange-600" /></div>
                    <div>
                      <p className="text-[8px] font-black uppercase text-gray-400 tracking-widest">Trạng thái thanh toán</p>
                      <p className={`text-sm font-black ${order.payment_status === 'PAID' ? 'text-green-600' : 'text-orange-600'}`}>
                        {order.payment_status === 'PAID' ? 'Đã thanh toán' : 'Chưa thanh toán'}
                      </p>
                    </div>
                  </div>
                  {isLeader && (
                    <button
                      onClick={handleTogglePayment}
                      disabled={updating}
                      className={`h-10 px-4 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all ${
                        order.payment_status === 'PAID' 
                          ? 'bg-gray-100 text-gray-500 hover:bg-gray-200' 
                          : 'bg-green-600 text-white hover:bg-green-700 shadow-lg shadow-green-100'
                      }`}
                    >
                      {order.payment_status === 'PAID' ? 'Đánh dấu chưa nộp' : 'Xác nhận đã nộp'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Right Column: Billing Info */}
        <div className="space-y-4">
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="bg-white rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-xl shadow-gray-100/50 p-6 space-y-4">
            <div className="text-center pb-4 border-b border-dashed border-gray-100">
              <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center text-green-600 mx-auto mb-3"><ShoppingBag className="w-6 h-6" /></div>
              <h3 className="font-black text-lg text-gray-900 tracking-tight">Chi phí cá nhân</h3>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between items-center text-[10px] font-medium">
                <span className="text-gray-500 font-bold uppercase tracking-widest leading-loose">Tổng giá trị</span>
                <span className="text-gray-900 font-black tracking-tight">{formatCurrency(order.total_price)}</span>
              </div>
              <div className="pt-3 border-t border-gray-100 flex justify-between items-center">
                <span className="text-gray-900 font-black uppercase text-[10px] tracking-wider">Cần đóng</span>
                <span className="text-xl font-black text-green-600">{formatCurrency(order.total_price)}</span>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
};
