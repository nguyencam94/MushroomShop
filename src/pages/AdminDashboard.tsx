import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  doc,
  updateDoc,
  serverTimestamp,
  deleteDoc,
  addDoc,
  getDocs,
  limit,
  writeBatch,
} from 'firebase/firestore';
import { db, Product, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../components/AuthProvider';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { AdminRevenueStats } from '../components/admin/AdminRevenueStats';
import { AdminCustomers } from '../components/admin/AdminCustomers';
import {
  AdminLuckySpinRecord,
  AdminOrder,
  AdminOrderItemRecord,
  downloadCsv,
  formatFullDateVi,
  normalizePhoneKey,
  toDateKey,
  toOrderDate,
} from '../components/admin/adminTypes';
import { formatCurrency } from '../lib/utils';
import {
  FARM_ASSETS,
  MUSHROOM_CATEGORIES,
  MUSHROOM_PRESET_IMAGES,
  formatKg,
  getTodayDateString,
  isMushroomProduct,
} from '../lib/farmAssets';
import {
  Loader2,
  Package,
  Clock,
  CheckCircle,
  Truck,
  XCircle,
  ChevronDown,
  User,
  Phone,
  MapPin,
  ShoppingCart,
  TrendingUp,
  Plus,
  Edit,
  Trash2,
  X,
  Save,
  Sprout,
  CalendarDays,
  Scale,
  BarChart3,
  Gift,
  Search,
  RotateCcw,
  Download,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';

type OrderItemRecord = AdminOrderItemRecord;
type Order = AdminOrder;
type AdminLuckySpin = AdminLuckySpinRecord;

const statusConfig = {
  pending: {
    label: 'Chờ xác nhận',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: Clock,
  },
  processing: {
    label: 'Đang hái & đóng gói',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    icon: Package,
  },
  shipped: {
    label: 'Đang giao',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    icon: Truck,
  },
  delivered: {
    label: 'Đã giao xong',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: CheckCircle,
  },
  cancelled: {
    label: 'Đã hủy',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    icon: XCircle,
  },
};

const HARVEST_BATCHES = [
  'Đợt sáng sớm (05:30)',
  'Đợt sáng nay (06:30)',
  'Đợt trưa (11:00)',
  'Đợt chiều (14:00)',
];

const UNITS = ['kg', 'bịch', 'combo'];

interface DailyDraft {
  dailyHarvestQty: string;
  stock: string;
  price: string;
  harvestBatch: string;
}

type AdminTab = 'daily' | 'orders' | 'customers' | 'stats' | 'products' | 'lucky';
type ProductFilter = 'all' | 'in_stock' | 'out_of_stock' | 'legacy';
type OrderStatusFilter = 'all' | Order['status'];

const VALID_TABS: AdminTab[] = ['daily', 'orders', 'customers', 'stats', 'products', 'lucky'];

export const AdminDashboard: React.FC = () => {
  const { user, profile, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramTab = searchParams.get('tab') as AdminTab | null;
  const initialTab: AdminTab = paramTab && VALID_TABS.includes(paramTab) ? paramTab : 'daily';

  const [orders, setOrders] = useState<Order[]>([]);
  const [luckySpins, setLuckySpins] = useState<AdminLuckySpin[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [orderItemsMap, setOrderItemsMap] = useState<Record<string, OrderItemRecord[]>>({});
  const [loadingOrderItems, setLoadingOrderItems] = useState<string | null>(null);

  // Daily harvest drafts keyed by product ID
  const [dailyDrafts, setDailyDrafts] = useState<Record<string, DailyDraft>>({});
  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Product management search, filter, selection & delete confirmation state
  const [productSearch, setProductSearch] = useState('');
  const [productFilter, setProductFilter] = useState<ProductFilter>('all');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [togglingStockId, setTogglingStockId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    mode: 'single' | 'bulk' | 'legacy';
    product?: Product;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Order management search & filters
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatusFilter>('all');
  const [orderDateFilter, setOrderDateFilter] = useState<string>('');

  useEffect(() => {
    if (paramTab && VALID_TABS.includes(paramTab) && paramTab !== activeTab) {
      setActiveTab(paramTab);
    }
  }, [paramTab]);

  const handleSelectTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setSearchParams(tab === 'daily' ? {} : { tab }, { replace: true });
  };

  const products = useMemo(() => allProducts.filter(isMushroomProduct), [allProducts]);
  const legacyProducts = useMemo(() => allProducts.filter((p) => !isMushroomProduct(p)), [allProducts]);

  // Keep selectedProductIds valid if items are deleted externally
  useEffect(() => {
    const existingIds = new Set(allProducts.map((p) => p.id).filter(Boolean) as string[]);
    setSelectedProductIds((prev) => prev.filter((id) => existingIds.has(id)));
  }, [allProducts]);

  const filteredManagedProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return allProducts.filter((p) => {
      if (productFilter === 'in_stock' && (p.stock ?? 0) <= 0) return false;
      if (productFilter === 'out_of_stock' && (p.stock ?? 0) > 0) return false;
      if (productFilter === 'legacy' && isMushroomProduct(p)) return false;
      if (!q) return true;
      return (
        (p.name || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.harvestBatch || '').toLowerCase().includes(q)
      );
    });
  }, [allProducts, productSearch, productFilter]);

  // Edit product modal
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [updating, setUpdating] = useState(false);
  const [editFormData, setEditFormData] = useState({
    name: '',
    description: '',
    price: '',
    unit: 'kg',
    imageUrl: '',
    category: MUSHROOM_CATEGORIES[0],
    stock: '',
    dailyHarvestQty: '',
    harvestBatch: HARVEST_BATCHES[0],
  });

  useEffect(() => {
    if (authLoading) return;

    const isAdmin = user?.email === 'nguyencam94@gmail.com' || profile?.role === 'admin';
    if (!isAdmin) {
      toast.error('Bạn không có quyền truy cập trang quản lý trại nấm');
      navigate('/');
      return;
    }

    const qOrders = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(300));
    const unsubscribeOrders = onSnapshot(
      qOrders,
      (snapshot) => {
        const orderList: Order[] = [];
        snapshot.forEach((docSnap) => {
          orderList.push({ id: docSnap.id, ...docSnap.data() } as Order);
        });
        setOrders(orderList);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );

    const qProducts = query(collection(db, 'products'), orderBy('createdAt', 'desc'));
    const unsubscribeProducts = onSnapshot(
      qProducts,
      (snapshot) => {
        const productList: Product[] = [];
        snapshot.forEach((docSnap) => {
          productList.push({ id: docSnap.id, ...docSnap.data() } as Product);
        });
        setAllProducts(productList);

        setDailyDrafts((prev) => {
          const next: Record<string, DailyDraft> = { ...prev };
          productList.forEach((p) => {
            if (!p.id) return;
            const currentStock = p.stock ?? 0;
            const currentHarvest = p.dailyHarvestQty ?? currentStock;
            next[p.id] = {
              dailyHarvestQty: String(currentHarvest),
              stock: String(currentStock),
              price: String(p.price ?? 0),
              harvestBatch: p.harvestBatch || HARVEST_BATCHES[0],
            };
          });
          return next;
        });

        setLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'products');
        setLoading(false);
      }
    );

    const qSpins = query(collection(db, 'luckySpins'), orderBy('createdAt', 'desc'), limit(100));
    const unsubscribeSpins = onSnapshot(
      qSpins,
      (snapshot) => {
        const list: AdminLuckySpin[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() } as AdminLuckySpin);
        });
        setLuckySpins(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'luckySpins');
      }
    );

    return () => {
      unsubscribeOrders();
      unsubscribeProducts();
      unsubscribeSpins();
    };
  }, [user, profile, authLoading, navigate]);

  const handleToggleOrder = async (orderId: string) => {
    if (expandedOrder === orderId) {
      setExpandedOrder(null);
      return;
    }
    setExpandedOrder(orderId);
    if (!orderItemsMap[orderId]) {
      setLoadingOrderItems(orderId);
      try {
        const itemsSnap = await getDocs(collection(db, 'orders', orderId, 'items'));
        const items: OrderItemRecord[] = [];
        itemsSnap.forEach((d) => {
          items.push({ id: d.id, ...d.data() } as OrderItemRecord);
        });
        setOrderItemsMap((prev) => ({ ...prev, [orderId]: items }));
      } catch (error) {
        console.error('Error loading order items:', error);
      } finally {
        setLoadingOrderItems(null);
      }
    }
  };

  const updateOrderStatus = async (orderId: string, newStatus: Order['status']) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
      toast.success('Đã cập nhật trạng thái đơn');
    } catch {
      toast.error('Không thể cập nhật trạng thái');
    }
  };

  const toggleSpinVoucherUsed = async (spin: AdminLuckySpin) => {
    try {
      await updateDoc(doc(db, 'luckySpins', spin.id), {
        used: !spin.used,
        usedOrderId: !spin.used ? spin.usedOrderId || 'admin_marked' : '',
        updatedAt: serverTimestamp(),
      });
      toast.success(!spin.used ? 'Đã đánh dấu đã sử dụng' : 'Đã khôi phục trạng thái chưa dùng');
    } catch {
      toast.error('Không thể cập nhật trạng thái voucher');
    }
  };

  const toggleProductSelection = (id: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredManagedProducts.map((p) => p.id).filter(Boolean) as string[];
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedProductIds.includes(id));
    if (allSelected) {
      setSelectedProductIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedProductIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const toggleProductAvailability = async (product: Product) => {
    if (!product.id) return;
    const isCurrentlyOut = (product.stock ?? 0) <= 0;
    const nextStock = isCurrentlyOut ? Math.max(product.dailyHarvestQty ?? 10, 1) : 0;
    setTogglingStockId(product.id);
    try {
      await updateDoc(doc(db, 'products', product.id), {
        stock: nextStock,
        updatedAt: serverTimestamp(),
      });
      toast.success(
        isCurrentlyOut
          ? `Đã mở bán lại "${product.name}" (${formatKg(nextStock)} ${product.unit || 'kg'})`
          : `Đã đánh dấu tạm hết hàng "${product.name}"`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `products/${product.id}`);
      toast.error('Không thể cập nhật trạng thái còn hàng');
    } finally {
      setTogglingStockId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmState) return;
    setDeleting(true);
    try {
      if (confirmState.mode === 'single' && confirmState.product?.id) {
        const pid = confirmState.product.id;
        await deleteDoc(doc(db, 'products', pid));
        if (editingProduct?.id === pid) setEditingProduct(null);
        setSelectedProductIds((prev) => prev.filter((id) => id !== pid));
        toast.success(`Đã xóa "${confirmState.product.name}"`);
      } else if (confirmState.mode === 'bulk' && selectedProductIds.length > 0) {
        const batch = writeBatch(db);
        selectedProductIds.forEach((id) => batch.delete(doc(db, 'products', id)));
        await batch.commit();
        toast.success(`Đã xóa ${selectedProductIds.length} mặt hàng`);
        setSelectedProductIds([]);
      } else if (confirmState.mode === 'legacy' && legacyProducts.length > 0) {
        const targets = legacyProducts.filter((p) => Boolean(p.id));
        const batch = writeBatch(db);
        targets.forEach((p) => batch.delete(doc(db, 'products', p.id as string)));
        await batch.commit();
        toast.success(`Đã xóa ${targets.length} mặt hàng cũ không phải nấm`);
      }
      setConfirmState(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'products');
      toast.error('Không thể xóa mặt hàng. Vui lòng kiểm tra quyền chủ trại và thử lại.');
    } finally {
      setDeleting(false);
    }
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setEditFormData({
      name: product.name,
      description: product.description,
      price: product.price.toString(),
      unit: product.unit || 'kg',
      imageUrl: product.imageUrl,
      category: product.category || MUSHROOM_CATEGORIES[0],
      stock: (product.stock ?? 0).toString(),
      dailyHarvestQty: (product.dailyHarvestQty ?? product.stock ?? 0).toString(),
      harvestBatch: product.harvestBatch || HARVEST_BATCHES[0],
    });
  };

  const handleUpdateProduct = async () => {
    if (!editingProduct?.id) return;
    if (!editFormData.name.trim() || !editFormData.description.trim() || !editFormData.price || !editFormData.imageUrl.trim()) {
      toast.error('Vui lòng điền đầy đủ thông tin sản phẩm');
      return;
    }

    setUpdating(true);
    try {
      const nextStock = Math.max(0, Number(editFormData.stock) || 0);
      const nextDaily = Math.max(nextStock, Number(editFormData.dailyHarvestQty) || nextStock);
      await updateDoc(doc(db, 'products', editingProduct.id), {
        name: editFormData.name.trim(),
        description: editFormData.description.trim(),
        price: Math.max(0, Number(editFormData.price) || 0),
        unit: editFormData.unit || 'kg',
        imageUrl: editFormData.imageUrl.trim(),
        category: editFormData.category,
        stock: nextStock,
        dailyHarvestQty: nextDaily,
        harvestBatch: editFormData.harvestBatch,
        harvestDate: getTodayDateString(),
        updatedAt: serverTimestamp(),
      });
      toast.success('Đã lưu thay đổi sản phẩm');
      setEditingProduct(null);
    } catch (error) {
      console.error('Error updating product:', error);
      toast.error('Có lỗi xảy ra khi cập nhật');
    } finally {
      setUpdating(false);
    }
  };

  const updateDraftField = (productId: string, field: keyof DailyDraft, value: string) => {
    setDailyDrafts((prev) => ({
      ...prev,
      [productId]: {
        ...(prev[productId] || { dailyHarvestQty: '0', stock: '0', price: '0', harvestBatch: HARVEST_BATCHES[0] }),
        [field]: value,
      },
    }));
  };

  const applyNewDailyBatch = (productId: string, kgAmount: number) => {
    setDailyDrafts((prev) => ({
      ...prev,
      [productId]: {
        ...(prev[productId] || { dailyHarvestQty: '0', stock: '0', price: '0', harvestBatch: HARVEST_BATCHES[0] }),
        dailyHarvestQty: String(kgAmount),
        stock: String(kgAmount),
      },
    }));
  };

  const saveDailyHarvestRow = async (product: Product) => {
    if (!product.id) return;
    const draft = dailyDrafts[product.id];
    if (!draft) return;

    const dailyQty = Math.max(0, Number(draft.dailyHarvestQty) || 0);
    const stockQty = Math.max(0, Number(draft.stock) || 0);
    const priceVal = Math.max(0, Number(draft.price) || 0);

    setSavingRowId(product.id);
    try {
      await updateDoc(doc(db, 'products', product.id), {
        dailyHarvestQty: dailyQty,
        stock: stockQty,
        price: priceVal,
        harvestBatch: draft.harvestBatch,
        harvestDate: getTodayDateString(),
        updatedAt: serverTimestamp(),
      });
      toast.success(`Đã cập nhật mẻ ${product.name}: còn ${formatKg(stockQty)} ${product.unit || 'kg'}`);
    } catch (error) {
      console.error(error);
      toast.error('Không thể cập nhật sản lượng hôm nay');
    } finally {
      setSavingRowId(null);
    }
  };

  const seedMushroomBatches = async () => {
    if (!user) return;
    setSeeding(true);
    const today = getTodayDateString();
    const samples = [
      {
        name: 'Nấm Sò Trắng Tươi (Hái sáng)',
        description:
          'Nấm sò trắng cánh dày, giòn ngọt tự nhiên, hái mới lúc 5h sáng trên giá thể mùn cưa cao su sạch. Phù hợp nấu canh, xào tỏi, nhúng lẩu.',
        price: 55000,
        unit: 'kg',
        stock: 15,
        soldCount: 0,
        dailyHarvestQty: 15,
        harvestDate: today,
        harvestBatch: 'Đợt sáng sớm (05:30)',
        imageUrl: FARM_ASSETS.whiteOyster,
        category: 'Nấm Sò Trắng',
        sellerId: user.uid,
        sellerName: 'Trại Nấm Sò',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {
        name: 'Nấm Sò Tím / Xám Hữu Cơ',
        description:
          'Nấm sò xám nâu thịt dai, vị ngọt đậm đà và thơm mùi gỗ tự nhiên. Được tưới bằng nước giếng khoan lọc sạch, không thuốc kích thích.',
        price: 65000,
        unit: 'kg',
        stock: 12,
        dailyHarvestQty: 12,
        harvestDate: today,
        harvestBatch: 'Đợt sáng sớm (05:30)',
        imageUrl: FARM_ASSETS.greyOyster,
        category: 'Nấm Sò Tím / Xám',
        sellerId: user.uid,
        sellerName: 'Trại Nấm Sò',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {
        name: 'Nấm Sò Hoàng Kim & Hồng',
        description:
          'Dòng nấm sò màu vàng rực và hồng phấn tự nhiên, giàu chất chống oxy hóa và đạm thực vật.',
        price: 90000,
        unit: 'kg',
        stock: 10,
        dailyHarvestQty: 10,
        harvestDate: today,
        harvestBatch: 'Đợt sáng nay (06:30)',
        imageUrl: FARM_ASSETS.goldenPinkOyster,
        category: 'Nấm Sò Hoàng Kim',
        sellerId: user.uid,
        sellerName: 'Trại Nấm Sò',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {
        name: 'Nấm Đùi Gà Tươi (Sò Vua)',
        description:
          'Thân nấm trắng chắc, mập mạp, khi nướng hoặc áp chảo có độ giòn sần sật hấp dẫn.',
        price: 85000,
        unit: 'kg',
        stock: 8,
        dailyHarvestQty: 8,
        harvestDate: today,
        harvestBatch: 'Đợt sáng nay (06:30)',
        imageUrl: FARM_ASSETS.kingOyster,
        category: 'Nấm Đùi Gà',
        sellerId: user.uid,
        sellerName: 'Trại Nấm Sò',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {
        name: 'Bịch Phôi Nấm Sò Trắng Tự Trồng',
        description:
          'Bịch phôi đã cấy tơ trắng đều khỏe mạnh, chỉ cần rạch nhẹ và tưới ẩm hàng ngày là thu hoạch nấm tươi ngay tại nhà.',
        price: 35000,
        unit: 'bịch',
        stock: 30,
        dailyHarvestQty: 30,
        harvestDate: today,
        harvestBatch: 'Đợt chiều (14:00)',
        imageUrl: FARM_ASSETS.growBag,
        category: 'Phôi Nấm Tự Trồng',
        sellerId: user.uid,
        sellerName: 'Trại Nấm Sò',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    ];

    try {
      await Promise.all(samples.map((item) => addDoc(collection(db, 'products'), item)));
      toast.success('Đã tạo 5 mẻ nấm sò mẫu cho hôm nay');
    } catch (error) {
      console.error(error);
      toast.error('Không thể tạo mẻ nấm mẫu');
    } finally {
      setSeeding(false);
    }
  };

  const farmStats = useMemo(() => {
    const kgProducts = products.filter((p) => (p.unit || 'kg') === 'kg' || p.unit === 'cân');
    const totalHarvestKg = kgProducts.reduce((s, p) => s + (p.dailyHarvestQty ?? p.stock ?? 0), 0);
    const remainingKg = kgProducts.reduce((s, p) => s + (p.stock ?? 0), 0);
    const totalRevenue = orders.reduce((acc, o) => acc + (o.status !== 'cancelled' ? o.totalAmount : 0), 0);
    const pendingOrders = orders.filter((o) => o.status === 'pending').length;
    const activeOrders = orders.filter((o) => o.status !== 'cancelled').length;
    const totalOrderedKg = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((acc, o) => acc + (o.totalWeightKg || 0), 0);

    const todayKey = toDateKey(new Date());
    const todayRevenue = orders.reduce((acc, o) => {
      if (o.status === 'cancelled') return acc;
      const d = toOrderDate(o.createdAt);
      return d && toDateKey(d) === todayKey ? acc + o.totalAmount : acc;
    }, 0);
    const customerKeys = new Set(
      orders.map((o) => {
        const pk = normalizePhoneKey(o.customerPhone);
        return pk.length >= 8 ? `phone_${pk}` : `uid_${o.userId || o.id}`;
      })
    );

    return {
      totalHarvestKg,
      remainingKg,
      totalRevenue,
      todayRevenue,
      pendingOrders,
      activeOrders,
      totalOrderedKg,
      uniqueCustomerCount: customerKeys.size,
    };
  }, [products, orders]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((order) => {
      if (orderStatusFilter !== 'all' && order.status !== orderStatusFilter) return false;
      if (orderDateFilter) {
        const d = toOrderDate(order.createdAt);
        if (!d || toDateKey(d) !== orderDateFilter) return false;
      }
      if (!q) return true;
      return (
        order.id.toLowerCase().includes(q) ||
        (order.customerName || order.userName || '').toLowerCase().includes(q) ||
        (order.customerPhone || '').toLowerCase().includes(q) ||
        (order.customerAddress || '').toLowerCase().includes(q) ||
        (order.itemsSummary || '').toLowerCase().includes(q) ||
        (order.voucherCode || '').toLowerCase().includes(q)
      );
    });
  }, [orders, orderSearch, orderStatusFilter, orderDateFilter]);

  const handleInspectDateOrders = (dateKey: string) => {
    setOrderDateFilter(dateKey);
    setOrderStatusFilter('all');
    setOrderSearch('');
    handleSelectTab('orders');
  };

  const handleExportOrdersCsv = () => {
    const headers = [
      'Mã đơn',
      'Ngày đặt',
      'Trạng thái',
      'Khách hàng',
      'Số điện thoại',
      'Địa chỉ',
      'Khung giờ giao',
      'Sản phẩm',
      'Khối lượng (kg)',
      'Mã voucher',
      'Giảm giá (VNĐ)',
      'Tổng tiền (VNĐ)',
      'Ghi chú',
    ];
    const rows = filteredOrders.map((o) => {
      const d = toOrderDate(o.createdAt);
      return [
        `#${o.id.slice(-6).toUpperCase()}`,
        d ? d.toLocaleString('vi-VN') : '',
        statusConfig[o.status]?.label || o.status,
        o.customerName || o.userName || '',
        o.customerPhone || '',
        o.customerAddress || '',
        o.deliverySlot || '',
        o.itemsSummary || '',
        o.totalWeightKg ?? 0,
        o.voucherCode || '',
        o.discountAmount || 0,
        o.totalAmount || 0,
        o.note || '',
      ];
    });
    downloadCsv(`don-hang-trai-nam-${toDateKey(new Date())}.csv`, headers, rows);
  };

  if (loading || authLoading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-700" />
      </div>
    );
  }

  return (
    <div className="py-4 sm:py-10 space-y-5 sm:space-y-8">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 pb-4 sm:pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-emerald-800">
            <Sprout className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>Quản lý trang trại · {getTodayDateString()}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-bold text-stone-900 tracking-tight">
            Bảng điều hành Trại Nấm Sò
          </h1>
          <p className="text-xs sm:text-sm text-stone-500">
            Cập nhật số cân nấm thu hoạch mỗi ngày và theo dõi đơn khách đặt trực tiếp.
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={seedMushroomBatches}
            disabled={seeding}
            className="h-10 sm:h-11 px-3 sm:px-4 rounded-xl border border-stone-200 bg-white text-stone-700 text-xs font-bold hover:border-emerald-700 hover:text-emerald-800 transition-colors flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
          >
            {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sprout className="w-4 h-4" />}
            <span>Thêm 5 mẻ mẫu</span>
          </button>
          <Link
            to="/add-product"
            className="flex-1 sm:flex-initial h-10 sm:h-11 px-4 sm:px-5 rounded-xl bg-emerald-800 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-emerald-900 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Đăng nấm mới</span>
          </Link>
        </div>
      </header>

      {legacyProducts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-amber-950 font-medium">
            Hiện còn {legacyProducts.length} mặt hàng cũ không phải nấm trong dữ liệu (đã được ẩn khỏi trang bán).
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setProductFilter('legacy');
                handleSelectTab('products');
              }}
              className="h-9 px-3.5 rounded-xl bg-white border border-amber-300 text-amber-950 text-xs font-bold hover:bg-amber-100 transition-colors cursor-pointer"
            >
              Xem danh sách
            </button>
            <button
              type="button"
              onClick={() => setConfirmState({ mode: 'legacy' })}
              className="h-9 px-4 rounded-xl bg-amber-900 text-white text-xs font-bold hover:bg-amber-950 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa hết mặt hàng cũ</span>
            </button>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <button
          type="button"
          onClick={() => handleSelectTab('daily')}
          className="text-left bg-white p-3.5 sm:p-5 rounded-2xl border border-stone-200 hover:border-emerald-700 transition-colors space-y-1.5 sm:space-y-2 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1 text-stone-500">
            <span className="text-[10.5px] sm:text-xs font-bold uppercase tracking-wider truncate">Còn lại hôm nay</span>
            <Scale className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-700 shrink-0" />
          </div>
          <p className="font-mono tabular-nums text-lg sm:text-3xl font-bold text-stone-900">
            {formatKg(farmStats.remainingKg)} kg
          </p>
          <p className="text-[11px] sm:text-xs text-stone-500 font-mono tabular-nums truncate">
            Tổng {formatKg(farmStats.totalHarvestKg)} kg đăng bán
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setOrderStatusFilter('pending');
            setOrderDateFilter('');
            handleSelectTab('orders');
          }}
          className="text-left bg-white p-3.5 sm:p-5 rounded-2xl border border-stone-200 hover:border-amber-600 transition-colors space-y-1.5 sm:space-y-2 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1 text-stone-500">
            <span className="text-[10.5px] sm:text-xs font-bold uppercase tracking-wider truncate">Chờ xác nhận</span>
            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600 shrink-0" />
          </div>
          <p className="font-mono tabular-nums text-lg sm:text-3xl font-bold text-stone-900">
            {farmStats.pendingOrders}
          </p>
          <p className="text-[11px] sm:text-xs text-stone-500 font-mono tabular-nums truncate">
            Tổng {orders.length} đơn
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleSelectTab('stats')}
          className="text-left bg-white p-3.5 sm:p-5 rounded-2xl border border-stone-200 hover:border-emerald-700 transition-colors space-y-1.5 sm:space-y-2 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1 text-stone-500">
            <span className="text-[10.5px] sm:text-xs font-bold uppercase tracking-wider truncate">Tổng doanh thu</span>
            <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-700 shrink-0" />
          </div>
          <p className="font-mono tabular-nums text-lg sm:text-3xl font-bold text-stone-900 truncate">
            {formatCurrency(farmStats.totalRevenue)}
          </p>
          <p className="text-[11px] sm:text-xs text-emerald-800 font-mono font-semibold tabular-nums truncate">
            Hôm nay: {formatCurrency(farmStats.todayRevenue)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleSelectTab('customers')}
          className="text-left bg-white p-3.5 sm:p-5 rounded-2xl border border-stone-200 hover:border-emerald-700 transition-colors space-y-1.5 sm:space-y-2 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1 text-stone-500">
            <span className="text-[10.5px] sm:text-xs font-bold uppercase tracking-wider truncate">Khách hàng</span>
            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-stone-700 shrink-0" />
          </div>
          <p className="font-mono tabular-nums text-lg sm:text-3xl font-bold text-stone-900">
            {farmStats.uniqueCustomerCount}
          </p>
          <p className="text-[11px] sm:text-xs text-stone-500 font-mono tabular-nums truncate">
            Đã đặt {formatKg(farmStats.totalOrderedKg)} kg
          </p>
        </button>
      </div>

      {/* Navigation Tabs: single-row scrollable strip on mobile */}
      <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap gap-2 border-b border-stone-200 pb-3 -mx-3 px-3 sm:mx-0 sm:px-0">
        {[
          { id: 'daily', label: `Cập nhật sản lượng (${products.length})` },
          { id: 'orders', label: `Đơn khách đặt (${orders.length})` },
          { id: 'customers', label: `Khách hàng (${farmStats.uniqueCustomerCount})` },
          { id: 'stats', label: 'Doanh thu theo ngày' },
          { id: 'products', label: `Quản lý mặt hàng (${allProducts.length})` },
          { id: 'lucky', label: `Vòng quay & Voucher (${luckySpins.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => handleSelectTab(tab.id as AdminTab)}
            className={`px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-emerald-800 text-white'
                : 'bg-white border border-stone-200 text-stone-600 hover:text-stone-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: DAILY HARVEST MANAGER */}
      {activeTab === 'daily' && (
        <section className="space-y-4">
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <CalendarDays className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-emerald-950">
                  Nhập số cân thu hoạch hôm nay ({getTodayDateString()})
                </h2>
                <p className="text-xs text-emerald-900/80 mt-0.5">
                  Chọn nhanh mốc 10 kg, 15 kg hoặc nhập chính xác số cân của từng loại nấm, sau đó nhấn &quot;Lưu mẻ&quot; để khách vào đặt ngay.
                </p>
              </div>
            </div>
          </div>

          {products.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-4">
              <p className="font-bold text-stone-700">Chưa có loại nấm nào được đăng bán.</p>
              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={seedMushroomBatches}
                  disabled={seeding}
                  className="h-11 px-5 rounded-xl bg-emerald-800 text-white text-sm font-bold"
                >
                  Tạo 5 mẻ nấm mẫu ngay
                </button>
                <Link
                  to="/add-product"
                  className="h-11 px-5 rounded-xl border border-stone-200 bg-white text-stone-800 text-sm font-bold flex items-center"
                >
                  Tự đăng thủ công
                </Link>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-stone-50 border-b border-stone-200">
                    <tr>
                      <th className="px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                        Loại nấm & Đợt hái
                      </th>
                      <th className="px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                        Tổng hái hôm nay
                      </th>
                      <th className="px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                        Còn lại mở bán
                      </th>
                      <th className="px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                        Giá bán (VNĐ)
                      </th>
                      <th className="px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500 text-right">
                        Cập nhật
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {products.map((product) => {
                      const pid = product.id || '';
                      const draft = dailyDrafts[pid] || {
                        dailyHarvestQty: String(product.dailyHarvestQty ?? product.stock ?? 0),
                        stock: String(product.stock ?? 0),
                        price: String(product.price ?? 0),
                        harvestBatch: product.harvestBatch || HARVEST_BATCHES[0],
                      };
                      const unit = product.unit || 'kg';
                      const isSaving = savingRowId === pid;

                      return (
                        <tr key={pid} className="hover:bg-stone-50/60 transition-colors">
                          <td className="px-5 py-4 min-w-[240px]">
                            <div className="flex items-center gap-3">
                              <img
                                src={product.imageUrl || FARM_ASSETS.whiteOyster}
                                alt={product.name}
                                className="w-12 h-12 rounded-xl object-cover border border-stone-200 shrink-0"
                              />
                              <div className="min-w-0 space-y-1">
                                <p className="font-bold text-stone-900 text-sm truncate">{product.name}</p>
                                <select
                                  value={draft.harvestBatch}
                                  onChange={(e) => updateDraftField(pid, 'harvestBatch', e.target.value)}
                                  className="text-xs bg-stone-50 border border-stone-200 rounded-lg px-2 py-1 text-stone-700 font-medium outline-none focus:border-emerald-700"
                                >
                                  {HARVEST_BATCHES.map((b) => (
                                    <option key={b} value={b}>
                                      {b}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          </td>

                          <td className="px-5 py-4 min-w-[190px]">
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  step="0.5"
                                  min="0"
                                  value={draft.dailyHarvestQty}
                                  onChange={(e) => updateDraftField(pid, 'dailyHarvestQty', e.target.value)}
                                  className="w-24 h-10 bg-stone-50 border border-stone-200 rounded-xl px-3 font-mono tabular-nums font-bold text-sm text-stone-900 outline-none focus:border-emerald-700"
                                />
                                <span className="text-xs font-bold text-stone-500">{unit}</span>
                              </div>
                              <div className="flex items-center gap-1">
                                {[10, 15, 20].map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => applyNewDailyBatch(pid, preset)}
                                    className="px-2 py-0.5 rounded-md border border-stone-200 bg-white text-[11px] font-mono tabular-nums font-bold text-stone-600 hover:border-emerald-700 hover:text-emerald-800"
                                  >
                                    Đặt {preset} {unit}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </td>

                          <td className="px-5 py-4 min-w-[160px]">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                step="0.5"
                                min="0"
                                value={draft.stock}
                                onChange={(e) => updateDraftField(pid, 'stock', e.target.value)}
                                className="w-24 h-10 bg-stone-50 border border-stone-200 rounded-xl px-3 font-mono tabular-nums font-bold text-sm text-emerald-900 outline-none focus:border-emerald-700"
                              />
                              <span className="text-xs font-bold text-stone-500">{unit}</span>
                            </div>
                          </td>

                          <td className="px-5 py-4 min-w-[160px]">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                step="1000"
                                min="0"
                                value={draft.price}
                                onChange={(e) => updateDraftField(pid, 'price', e.target.value)}
                                className="w-28 h-10 bg-stone-50 border border-stone-200 rounded-xl px-3 font-mono tabular-nums font-bold text-sm text-stone-900 outline-none focus:border-emerald-700"
                              />
                              <span className="text-xs text-stone-500">/{unit}</span>
                            </div>
                          </td>

                          <td className="px-5 py-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                onClick={() => saveDailyHarvestRow(product)}
                                disabled={isSaving}
                                className="h-10 px-4 rounded-xl bg-emerald-800 text-white text-xs font-bold hover:bg-emerald-900 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                              >
                                {isSaving ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Save className="w-3.5 h-3.5" />
                                )}
                                Lưu mẻ
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmState({ mode: 'single', product })}
                                className="h-10 w-10 rounded-xl bg-red-50 text-red-600 hover:bg-red-600 hover:text-white transition-colors inline-flex items-center justify-center cursor-pointer"
                                title={`Xóa "${product.name}"`}
                                aria-label={`Xóa ${product.name}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: ORDERS */}
      {activeTab === 'orders' && (
        <section className="space-y-4">
          {/* Orders Filter & Search Toolbar */}
          <div className="bg-white border border-stone-200 rounded-2xl p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative w-full lg:w-80">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Tìm mã đơn, tên, SĐT, địa chỉ..."
                  className="w-full h-10 bg-stone-50 border border-stone-200 rounded-xl pl-10 pr-8 text-sm outline-none focus:border-emerald-700"
                />
                {orderSearch && (
                  <button
                    type="button"
                    onClick={() => setOrderSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                    aria-label="Xóa tìm kiếm"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOrderDateFilter(orderDateFilter === toDateKey(new Date()) ? '' : toDateKey(new Date()))}
                  className={`h-10 px-3.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    orderDateFilter === toDateKey(new Date())
                      ? 'bg-emerald-800 text-white border-emerald-800'
                      : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                  }`}
                >
                  Hôm nay
                </button>
                <label className="inline-flex items-center gap-1.5 h-10 px-3 bg-stone-50 border border-stone-200 rounded-xl text-xs font-semibold text-stone-600">
                  <CalendarDays className="w-4 h-4 text-emerald-800 shrink-0" />
                  <input
                    type="date"
                    value={orderDateFilter}
                    onChange={(e) => setOrderDateFilter(e.target.value)}
                    className="bg-transparent outline-none font-mono text-stone-900"
                    aria-label="Lọc đơn theo ngày"
                  />
                </label>
                {orderDateFilter && (
                  <button
                    type="button"
                    onClick={() => setOrderDateFilter('')}
                    className="h-10 px-3 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-600 hover:text-stone-900 cursor-pointer"
                  >
                    Bỏ lọc ngày ({formatFullDateVi(orderDateFilter)})
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportOrdersCsv}
                  disabled={filteredOrders.length === 0}
                  className="h-10 px-4 rounded-xl border border-stone-200 bg-white hover:border-emerald-800 hover:text-emerald-800 text-xs font-bold text-stone-700 inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Xuất CSV</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-xl overflow-x-auto">
              {(
                [
                  { id: 'all', label: `Tất cả (${orders.length})` },
                  ...(Object.keys(statusConfig) as Order['status'][]).map((s) => ({
                    id: s,
                    label: `${statusConfig[s].label} (${orders.filter((o) => o.status === s).length})`,
                  })),
                ] as { id: OrderStatusFilter; label: string }[]
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setOrderStatusFilter(chip.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    orderStatusFilter === chip.id
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-3 text-stone-500 text-sm">
              <p>
                {orders.length === 0
                  ? 'Chưa có đơn đặt nấm nào từ khách hàng.'
                  : 'Không tìm thấy đơn hàng nào khớp bộ lọc hiện tại.'}
              </p>
              {orders.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setOrderSearch('');
                    setOrderStatusFilter('all');
                    setOrderDateFilter('');
                  }}
                  className="h-9 px-4 rounded-xl border border-stone-200 bg-white text-stone-700 text-xs font-bold hover:bg-stone-50 cursor-pointer"
                >
                  Xem tất cả đơn hàng
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-3">
              {filteredOrders.map((order) => {
                const status = statusConfig[order.status] || statusConfig.pending;
                const StatusIcon = status.icon;
                const isExpanded = expandedOrder === order.id;
                const items = orderItemsMap[order.id] || [];

                return (
                  <div
                    key={order.id}
                    className="bg-white border border-stone-200 rounded-2xl overflow-hidden"
                  >
                    <div
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:bg-stone-50/60 transition-colors"
                      onClick={() => handleToggleOrder(order.id)}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono tabular-nums font-bold text-stone-900 text-sm">
                            #{order.id.slice(-6).toUpperCase()}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-bold border ${status.badgeClass}`}
                          >
                            <StatusIcon className="w-3.5 h-3.5" />
                            {status.label}
                          </span>
                          {order.deliverySlot && (
                            <span className="text-xs font-medium text-stone-500">
                              · {order.deliverySlot}
                            </span>
                          )}
                          {order.isGuest && (
                            <span className="text-xs font-medium text-stone-500">
                              · Khách đặt nhanh
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-bold text-stone-800 truncate">
                          {order.itemsSummary || 'Đơn đặt nấm tại trại'}
                        </p>
                        <p className="text-xs text-stone-500">
                          {order.customerName || order.userName}
                          {order.customerPhone ? ` · ${order.customerPhone}` : ''}
                          {' · '}
                          {order.createdAt?.toDate
                            ? order.createdAt.toDate().toLocaleString('vi-VN')
                            : 'Vừa đặt'}
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 shrink-0">
                        <div className="flex items-center gap-2">
                          {order.customerPhone && (
                            <a
                              href={`tel:${order.customerPhone}`}
                              onClick={(e) => e.stopPropagation()}
                              className="h-9 px-3 rounded-xl border border-stone-200 bg-white hover:border-emerald-800 hover:text-emerald-800 text-stone-700 text-xs font-bold inline-flex items-center gap-1 transition-colors"
                              title="Gọi khách"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span className="hidden md:inline">Gọi</span>
                            </a>
                          )}
                          {order.status === 'pending' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateOrderStatus(order.id, 'processing');
                              }}
                              className="h-9 px-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                              <span>Xác nhận</span>
                            </button>
                          )}
                        </div>

                        <div className="text-left sm:text-right">
                          {order.totalWeightKg ? (
                            <p className="text-xs font-mono tabular-nums text-stone-500">
                              {formatKg(order.totalWeightKg)} kg
                            </p>
                          ) : null}
                          <p className="font-mono tabular-nums text-xl font-bold text-stone-900">
                            {formatCurrency(order.totalAmount)}
                          </p>
                        </div>
                        <ChevronDown
                          className={`w-5 h-5 text-stone-400 transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-5 pb-6 pt-4 border-t border-stone-100 bg-stone-50/50 space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {/* Customer Delivery Details */}
                          <div className="space-y-3">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                              Thông tin giao nhận
                            </h4>
                            <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-2.5 text-sm">
                              <div className="flex items-center gap-2.5 text-stone-800 font-semibold">
                                <User className="w-4 h-4 text-stone-400 shrink-0" />
                                <span>{order.customerName || order.userName}</span>
                              </div>
                              <div className="flex items-center gap-2.5 text-stone-700 font-mono tabular-nums">
                                <Phone className="w-4 h-4 text-stone-400 shrink-0" />
                                <span>{order.customerPhone || order.userEmail || 'Không có SĐT'}</span>
                              </div>
                              <div className="flex items-start gap-2.5 text-stone-700">
                                <MapPin className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
                                <span>{order.customerAddress || 'Chưa cung cấp địa chỉ'}</span>
                              </div>
                              {order.voucherCode && (
                                <p className="text-xs text-emerald-800 bg-emerald-50 rounded-lg p-2.5 border border-emerald-200 font-semibold">
                                  Ưu đãi vòng quay: <span className="font-mono">{order.voucherCode}</span>
                                  {order.discountAmount ? ` (-${formatCurrency(order.discountAmount)})` : ''}
                                  {order.bonusGift ? ` · ${order.bonusGift}` : ''}
                                </p>
                              )}
                              {order.note && (
                                <p className="text-xs text-stone-600 bg-stone-50 rounded-lg p-2.5 border border-stone-100">
                                  Ghi chú: {order.note}
                                </p>
                              )}
                            </div>

                            {/* Line items */}
                            <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-2.5">
                              <h5 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                                Chi tiết nấm đặt
                              </h5>
                              {loadingOrderItems === order.id ? (
                                <div className="py-3 flex items-center gap-2 text-xs text-stone-500">
                                  <Loader2 className="w-4 h-4 animate-spin" /> Đang tải chi tiết...
                                </div>
                              ) : items.length > 0 ? (
                                <div className="divide-y divide-stone-100">
                                  {items.map((item) => (
                                    <div key={item.id} className="py-2 flex items-center justify-between gap-3 text-sm">
                                      <div className="min-w-0">
                                        <p className="font-semibold text-stone-900 truncate">{item.productName}</p>
                                        <p className="text-xs text-stone-500 font-mono tabular-nums">
                                          {formatKg(item.quantity)} {item.unit || 'kg'} × {formatCurrency(item.price)}
                                        </p>
                                      </div>
                                      <span className="font-mono tabular-nums font-bold text-stone-900 shrink-0">
                                        {formatCurrency(Math.round(item.price * item.quantity))}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-sm text-stone-700">{order.itemsSummary || 'Không có chi tiết dòng hàng'}</p>
                              )}
                            </div>
                          </div>

                          {/* Status Actions */}
                          <div className="space-y-3">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                              Cập nhật trạng thái đơn
                            </h4>
                            <div className="grid grid-cols-2 gap-2.5">
                              {(Object.keys(statusConfig) as (keyof typeof statusConfig)[]).map((s) => (
                                <button
                                  key={s}
                                  onClick={() => updateOrderStatus(order.id, s)}
                                  className={`px-3.5 py-3 rounded-xl text-xs font-bold border transition-colors text-left ${
                                    order.status === s
                                      ? 'bg-emerald-800 text-white border-emerald-800'
                                      : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                                  }`}
                                >
                                  {statusConfig[s].label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: FULL PRODUCT MANAGEMENT & DELETE */}
      {activeTab === 'products' && (
        <section className="space-y-4">
          {/* Toolbar: Search, Filter & Bulk Actions */}
          <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-grow">
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Tìm tên mặt hàng, phân loại..."
                  className="w-full h-10 bg-stone-50 border border-stone-200 rounded-xl pl-10 pr-8 text-sm outline-none focus:border-emerald-700"
                />
                {productSearch && (
                  <button
                    type="button"
                    onClick={() => setProductSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-stone-400 hover:text-stone-700 cursor-pointer"
                    aria-label="Xóa tìm kiếm"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-xl overflow-x-auto">
                {[
                  { id: 'all', label: `Tất cả (${allProducts.length})` },
                  { id: 'in_stock', label: `Còn hàng (${allProducts.filter((p) => (p.stock ?? 0) > 0).length})` },
                  { id: 'out_of_stock', label: `Hết hàng (${allProducts.filter((p) => (p.stock ?? 0) <= 0).length})` },
                  ...(legacyProducts.length > 0
                    ? [{ id: 'legacy', label: `Mặt hàng khác (${legacyProducts.length})` }]
                    : []),
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setProductFilter(f.id as ProductFilter)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      productFilter === f.id
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {selectedProductIds.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedProductIds([])}
                    className="h-10 px-3 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-600 hover:text-stone-900 cursor-pointer"
                  >
                    Bỏ chọn
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmState({ mode: 'bulk' })}
                    className="h-10 px-4 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa đã chọn ({selectedProductIds.length})</span>
                  </button>
                </>
              )}
              <Link
                to="/add-product"
                className="h-10 px-4 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm mặt hàng</span>
              </Link>
            </div>
          </div>

          {filteredManagedProducts.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-stone-700">
                {allProducts.length === 0
                  ? 'Chưa có mặt hàng nào trên trang.'
                  : 'Không tìm thấy mặt hàng phù hợp với bộ lọc hiện tại.'}
              </p>
              <div className="flex items-center justify-center gap-2.5">
                {allProducts.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setProductSearch('');
                      setProductFilter('all');
                    }}
                    className="h-10 px-4 rounded-xl border border-stone-200 bg-white text-stone-700 text-xs font-bold hover:bg-stone-50 cursor-pointer"
                  >
                    Xem tất cả mặt hàng
                  </button>
                ) : (
                  <Link
                    to="/add-product"
                    className="h-10 px-4 rounded-xl bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Đăng loại nấm mới
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-stone-50 border-b border-stone-200">
                    <tr>
                      <th className="pl-5 pr-2 py-3.5 w-10">
                        <input
                          type="checkbox"
                          checked={
                            filteredManagedProducts.length > 0 &&
                            filteredManagedProducts
                              .filter((p) => Boolean(p.id))
                              .every((p) => selectedProductIds.includes(p.id as string))
                          }
                          onChange={toggleSelectAllVisible}
                          aria-label="Chọn tất cả mặt hàng đang hiển thị"
                          className="w-4 h-4 rounded border-stone-300 accent-emerald-800 cursor-pointer"
                        />
                      </th>
                      <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                        Mặt hàng
                      </th>
                      <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                        Phân loại
                      </th>
                      <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                        Giá bán
                      </th>
                      <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                        Còn / Tổng
                      </th>
                      <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                        Trạng thái
                      </th>
                      <th className="px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500 text-right">
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredManagedProducts.map((product) => {
                      const pid = product.id || '';
                      const isSelected = selectedProductIds.includes(pid);
                      const isMushroom = isMushroomProduct(product);
                      const isOut = (product.stock ?? 0) <= 0;
                      const isToggling = togglingStockId === pid;

                      return (
                        <tr
                          key={pid}
                          className={`transition-colors ${
                            isSelected ? 'bg-emerald-50/40' : 'hover:bg-stone-50/60'
                          }`}
                        >
                          <td className="pl-5 pr-2 py-3.5">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleProductSelection(pid)}
                              aria-label={`Chọn ${product.name}`}
                              className="w-4 h-4 rounded border-stone-300 accent-emerald-800 cursor-pointer"
                            />
                          </td>
                          <td className="px-4 py-3.5 min-w-[220px]">
                            <div className="flex items-center gap-3">
                              <img
                                src={product.imageUrl || FARM_ASSETS.whiteOyster}
                                alt={product.name}
                                className="w-11 h-11 rounded-xl object-cover border border-stone-200 shrink-0"
                                referrerPolicy="no-referrer"
                              />
                              <div className="min-w-0">
                                <p className="font-bold text-stone-900 text-sm truncate max-w-[260px]">
                                  {product.name}
                                </p>
                                <p className="text-xs text-stone-500 truncate">
                                  {isMushroom
                                    ? product.harvestBatch || 'Thu hoạch trong ngày'
                                    : 'Mặt hàng cũ · đang ẩn khỏi trang bán'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs font-medium text-stone-600 whitespace-nowrap">
                            {product.category || 'Chưa phân loại'}
                          </td>
                          <td className="px-4 py-3.5 font-mono tabular-nums font-bold text-stone-900 text-sm whitespace-nowrap">
                            {formatCurrency(product.price)}
                            <span className="text-xs font-normal text-stone-500">
                              /{product.unit || 'kg'}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-mono tabular-nums text-sm text-stone-800 whitespace-nowrap">
                            <span className={`font-bold ${isOut ? 'text-red-700' : 'text-emerald-800'}`}>
                              {formatKg(product.stock ?? 0)}
                            </span>
                            {' / '}
                            {formatKg(product.dailyHarvestQty ?? product.stock ?? 0)} {product.unit || 'kg'}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <button
                              type="button"
                              disabled={isToggling}
                              onClick={() => toggleProductAvailability(product)}
                              className={`text-xs font-semibold inline-flex items-center gap-1 hover:underline disabled:opacity-50 cursor-pointer ${
                                isOut ? 'text-amber-800' : 'text-emerald-800'
                              }`}
                              title={isOut ? 'Bấm để mở bán lại' : 'Bấm để tạm đánh dấu hết hàng'}
                            >
                              {isToggling ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : isOut ? (
                                <RotateCcw className="w-3.5 h-3.5" />
                              ) : null}
                              <span>{isOut ? 'Hết hàng · Mở lại' : 'Đang mở bán'}</span>
                            </button>
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditModal(product)}
                                className="h-9 px-3 bg-stone-100 text-stone-700 rounded-xl hover:bg-emerald-800 hover:text-white transition-colors inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                                aria-label={`Sửa ${product.name}`}
                              >
                                <Edit className="w-3.5 h-3.5" />
                                <span>Sửa</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmState({ mode: 'single', product })}
                                className="h-9 px-3 bg-red-50 text-red-700 rounded-xl hover:bg-red-700 hover:text-white transition-colors inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                                aria-label={`Xóa ${product.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Xóa</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: LUCKY WHEEL SPINS & VOUCHERS */}
      {activeTab === 'lucky' && (
        <section className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-stone-200">
              <p className="text-xs font-bold text-stone-500">Tổng lượt quay</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-stone-900 mt-1">
                {luckySpins.length}
              </p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-stone-200">
              <p className="text-xs font-bold text-stone-500">Voucher 5K / 10K</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-emerald-800 mt-1">
                {luckySpins.filter((s) => s.prizeKey === 'voucher_5k' || s.prizeKey === 'voucher_10k').length}
              </p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-stone-200">
              <p className="text-xs font-bold text-stone-500">Tặng 1 kg nấm</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-amber-700 mt-1">
                {luckySpins.filter((s) => s.prizeKey === 'free_1kg').length}
              </p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-stone-200">
              <p className="text-xs font-bold text-stone-500">Đã sử dụng</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-stone-700 mt-1">
                {luckySpins.filter((s) => s.used).length}
              </p>
            </div>
          </div>

          {luckySpins.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-2">
              <Gift className="w-8 h-8 text-stone-300 mx-auto" />
              <p className="text-sm font-semibold text-stone-700">Chưa có khách nào quay vòng quay may mắn.</p>
            </div>
          ) : (
            <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-stone-50 border-b border-stone-200">
                    <tr>
                      <th className="px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">Đơn hàng</th>
                      <th className="px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">Khách hàng</th>
                      <th className="px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">Kết quả quay</th>
                      <th className="px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">Mã ưu đãi</th>
                      <th className="px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500 text-right">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-sm">
                    {luckySpins.map((spin) => (
                      <tr key={spin.id} className="hover:bg-stone-50/60">
                        <td className="px-5 py-3.5 font-mono font-bold text-stone-900">
                          #{spin.orderId.slice(-6).toUpperCase()}
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-stone-900">{spin.customerName || 'Khách'}</p>
                          {spin.customerPhone && (
                            <p className="text-xs font-mono text-stone-500">{spin.customerPhone}</p>
                          )}
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-stone-800">
                          {spin.prizeLabel}
                        </td>
                        <td className="px-5 py-3.5 font-mono font-bold text-emerald-800">
                          {spin.voucherCode || '—'}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {spin.prizeKey === 'luck' ? (
                            <span className="text-xs text-stone-400">Không phát sinh mã</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleSpinVoucherUsed(spin)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                                spin.used
                                  ? 'bg-stone-100 text-stone-600 border-stone-200 hover:bg-stone-200'
                                  : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                              }`}
                            >
                              {spin.used ? 'Đã sử dụng' : 'Chưa dùng'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB: CUSTOMERS DIRECTORY */}
      {activeTab === 'customers' && (
        <AdminCustomers
          orders={orders}
          luckySpins={luckySpins}
          onUpdateOrderStatus={updateOrderStatus}
        />
      )}

      {/* TAB: DAILY REVENUE ANALYTICS */}
      {activeTab === 'stats' && (
        <AdminRevenueStats
          orders={orders}
          products={products}
          onInspectDate={handleInspectDateOrders}
        />
      )}

      {/* Edit Product Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            onClick={() => setEditingProduct(null)}
            className="absolute inset-0 bg-stone-950/60 backdrop-blur-sm"
          />
          <div className="bg-white rounded-3xl w-full max-w-3xl overflow-hidden relative z-10 shadow-2xl border border-stone-200 flex flex-col max-h-[90vh]">
            <div className="bg-emerald-900 px-6 py-5 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-display text-xl font-bold">Chỉnh sửa thông tin nấm</h3>
                <p className="text-emerald-100 text-xs mt-0.5">{editingProduct.name}</p>
              </div>
              <button
                onClick={() => setEditingProduct(null)}
                className="p-2 hover:bg-white/10 rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
                      Tên sản phẩm
                    </label>
                    <input
                      type="text"
                      className="w-full h-11 bg-stone-50 border border-stone-200 rounded-xl px-4 text-sm font-semibold outline-none focus:border-emerald-700"
                      value={editFormData.name}
                      onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
                        Giá (VNĐ)
                      </label>
                      <input
                        type="number"
                        className="w-full h-11 bg-stone-50 border border-stone-200 rounded-xl px-4 font-mono tabular-nums text-sm font-bold outline-none focus:border-emerald-700"
                        value={editFormData.price}
                        onChange={(e) => setEditFormData({ ...editFormData, price: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
                        Đơn vị tính
                      </label>
                      <select
                        className="w-full h-11 bg-stone-50 border border-stone-200 rounded-xl px-4 text-sm font-bold outline-none focus:border-emerald-700"
                        value={editFormData.unit}
                        onChange={(e) => setEditFormData({ ...editFormData, unit: e.target.value })}
                      >
                        {UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
                        Tổng hái hôm nay
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        className="w-full h-11 bg-stone-50 border border-stone-200 rounded-xl px-4 font-mono tabular-nums text-sm font-bold outline-none focus:border-emerald-700"
                        value={editFormData.dailyHarvestQty}
                        onChange={(e) => setEditFormData({ ...editFormData, dailyHarvestQty: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
                        Còn lại mở bán
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        className="w-full h-11 bg-stone-50 border border-stone-200 rounded-xl px-4 font-mono tabular-nums text-sm font-bold outline-none focus:border-emerald-700"
                        value={editFormData.stock}
                        onChange={(e) => setEditFormData({ ...editFormData, stock: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
                        Loại nấm
                      </label>
                      <select
                        className="w-full h-11 bg-stone-50 border border-stone-200 rounded-xl px-3 text-sm font-semibold outline-none focus:border-emerald-700"
                        value={editFormData.category}
                        onChange={(e) => setEditFormData({ ...editFormData, category: e.target.value })}
                      >
                        {MUSHROOM_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
                        Đợt hái
                      </label>
                      <select
                        className="w-full h-11 bg-stone-50 border border-stone-200 rounded-xl px-3 text-sm font-semibold outline-none focus:border-emerald-700"
                        value={editFormData.harvestBatch}
                        onChange={(e) => setEditFormData({ ...editFormData, harvestBatch: e.target.value })}
                      >
                        {HARVEST_BATCHES.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
                      Chọn ảnh mẫu hoặc dán link ảnh
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {MUSHROOM_PRESET_IMAGES.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setEditFormData({ ...editFormData, imageUrl: preset.url })}
                          className={`rounded-xl overflow-hidden border-2 transition-all aspect-[4/3] ${
                            editFormData.imageUrl === preset.url
                              ? 'border-emerald-700'
                              : 'border-stone-200 opacity-80 hover:opacity-100'
                          }`}
                          title={preset.label}
                        >
                          <img src={preset.url} alt={preset.label} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      className="w-full h-10 bg-stone-50 border border-stone-200 rounded-xl px-3 text-xs font-medium outline-none focus:border-emerald-700 mt-2"
                      value={editFormData.imageUrl}
                      onChange={(e) => setEditFormData({ ...editFormData, imageUrl: e.target.value })}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
                      Mô tả chi tiết
                    </label>
                    <textarea
                      rows={4}
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-sm outline-none focus:border-emerald-700 resize-none"
                      value={editFormData.description}
                      onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-stone-50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmState({ mode: 'single', product: editingProduct })}
                className="h-11 px-4 bg-red-50 text-red-700 border border-red-200 rounded-xl font-bold text-sm hover:bg-red-700 hover:text-white transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Xóa mặt hàng</span>
              </button>
              <div className="flex items-center gap-2.5 ml-auto">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="h-11 px-5 bg-white text-stone-700 border border-stone-200 rounded-xl font-bold text-sm hover:bg-stone-100 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleUpdateProduct}
                  disabled={updating}
                  className="h-11 px-6 bg-emerald-800 text-white rounded-xl font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
                >
                  {updating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Lưu thay đổi</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        loading={deleting}
        title={
          confirmState?.mode === 'bulk'
            ? `Xóa ${selectedProductIds.length} mặt hàng đã chọn?`
            : confirmState?.mode === 'legacy'
            ? `Xóa ${legacyProducts.length} mặt hàng cũ không phải nấm?`
            : `Xóa "${confirmState?.product?.name || 'mặt hàng này'}"?`
        }
        description={
          confirmState?.mode === 'bulk'
            ? 'Các mặt hàng đã chọn sẽ bị xóa vĩnh viễn khỏi trang bán và không thể khôi phục.'
            : confirmState?.mode === 'legacy'
            ? 'Toàn bộ mặt hàng cũ không phải nấm sẽ bị xóa vĩnh viễn khỏi dữ liệu.'
            : 'Mặt hàng này sẽ bị xóa vĩnh viễn khỏi trang bán. Các đơn hàng khách đã đặt trước đó vẫn được giữ nguyên.'
        }
        confirmLabel={
          confirmState?.mode === 'bulk'
            ? `Xóa ${selectedProductIds.length} mục`
            : confirmState?.mode === 'legacy'
            ? `Xóa ${legacyProducts.length} mục cũ`
            : 'Xóa mặt hàng'
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleting) setConfirmState(null);
        }}
      />
    </div>
  );
};
