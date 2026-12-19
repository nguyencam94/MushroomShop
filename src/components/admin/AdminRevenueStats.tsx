import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Download,
  Scale,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Product } from '../../lib/firebase';
import { formatKg } from '../../lib/farmAssets';
import { formatCurrency } from '../../lib/utils';
import {
  AdminOrder,
  ORDER_STATUS_META,
  downloadCsv,
  formatFullDateVi,
  formatShortDateVi,
  toDateKey,
  toOrderDate,
} from './adminTypes';

type RangeKey = '7d' | '14d' | '30d' | 'all';

interface DailyBucket {
  dateKey: string;
  label: string;
  totalOrders: number;
  activeOrders: number;
  deliveredOrders: number;
  pendingOrders: number;
  cancelledOrders: number;
  revenue: number;
  discountTotal: number;
  weightKg: number;
  orders: AdminOrder[];
}

interface AdminRevenueStatsProps {
  orders: AdminOrder[];
  products: Product[];
  onInspectDate: (dateKey: string) => void;
}

const RANGE_OPTIONS: { id: RangeKey; label: string; days?: number }[] = [
  { id: '7d', label: '7 ngày', days: 7 },
  { id: '14d', label: '14 ngày', days: 14 },
  { id: '30d', label: '30 ngày', days: 30 },
  { id: 'all', label: 'Tất cả' },
];

export const AdminRevenueStats: React.FC<AdminRevenueStatsProps> = ({
  orders,
  products,
  onInspectDate,
}) => {
  const [range, setRange] = useState<RangeKey>('14d');
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const todayKey = useMemo(() => toDateKey(new Date()), []);

  const {
    chartData,
    tableRows,
    periodOrders,
    summary,
    prevRevenueDeltaPct,
  } = useMemo(() => {
    const bucketMap = new Map<string, DailyBucket>();

    const getOrCreate = (key: string): DailyBucket => {
      let existing = bucketMap.get(key);
      if (!existing) {
        existing = {
          dateKey: key,
          label: formatShortDateVi(key),
          totalOrders: 0,
          activeOrders: 0,
          deliveredOrders: 0,
          pendingOrders: 0,
          cancelledOrders: 0,
          revenue: 0,
          discountTotal: 0,
          weightKg: 0,
          orders: [],
        };
        bucketMap.set(key, existing);
      }
      return existing;
    };

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const activeOpt = RANGE_OPTIONS.find((r) => r.id === range);
    const days = activeOpt?.days;

    let minDateKey = '';
    let prevStart: Date | null = null;
    let prevEnd: Date | null = null;

    if (days) {
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(todayStart);
        d.setDate(todayStart.getDate() - i);
        getOrCreate(toDateKey(d));
      }
      const startDate = new Date(todayStart);
      startDate.setDate(todayStart.getDate() - (days - 1));
      minDateKey = toDateKey(startDate);

      prevEnd = new Date(startDate);
      prevEnd.setDate(startDate.getDate() - 1);
      prevStart = new Date(prevEnd);
      prevStart.setDate(prevEnd.getDate() - (days - 1));
    }

    const filteredOrders: AdminOrder[] = [];
    let prevPeriodRevenue = 0;

    for (const order of orders) {
      const date = toOrderDate(order.createdAt);
      if (!date) continue;
      const key = toDateKey(date);

      if (days && minDateKey && key < minDateKey) {
        if (prevStart && prevEnd) {
          const prevStartKey = toDateKey(prevStart);
          const prevEndKey = toDateKey(prevEnd);
          if (key >= prevStartKey && key <= prevEndKey && order.status !== 'cancelled') {
            prevPeriodRevenue += order.totalAmount || 0;
          }
        }
        continue;
      }

      filteredOrders.push(order);
      const b = getOrCreate(key);
      b.totalOrders += 1;
      b.orders.push(order);

      if (order.status === 'cancelled') {
        b.cancelledOrders += 1;
      } else {
        b.activeOrders += 1;
        b.revenue += order.totalAmount || 0;
        b.discountTotal += order.discountAmount || 0;
        b.weightKg += order.totalWeightKg || 0;
        if (order.status === 'delivered') b.deliveredOrders += 1;
        if (order.status === 'pending') b.pendingOrders += 1;
      }
    }

    const ascending = Array.from(bucketMap.values()).sort((a, b) =>
      a.dateKey.localeCompare(b.dateKey)
    );
    const descending = [...ascending].reverse();

    const activeOrders = filteredOrders.filter((o) => o.status !== 'cancelled');
    const deliveredOrders = activeOrders.filter((o) => o.status === 'delivered');
    const revenue = activeOrders.reduce((s, o) => s + (o.totalAmount || 0), 0);
    const weightKg = activeOrders.reduce((s, o) => s + (o.totalWeightKg || 0), 0);
    const discountTotal = activeOrders.reduce((s, o) => s + (o.discountAmount || 0), 0);
    const avgOrderValue = activeOrders.length > 0 ? Math.round(revenue / activeOrders.length) : 0;
    const deliveredRate =
      activeOrders.length > 0 ? Math.round((deliveredOrders.length / activeOrders.length) * 100) : 0;

    const todayBucket = ascending.find((b) => b.dateKey === todayKey);
    const deltaPct =
      days && prevPeriodRevenue > 0
        ? Math.round(((revenue - prevPeriodRevenue) / prevPeriodRevenue) * 100)
        : null;

    return {
      chartData: ascending,
      tableRows: descending,
      periodOrders: filteredOrders,
      summary: {
        revenue,
        todayRevenue: todayBucket?.revenue || 0,
        todayOrders: todayBucket?.activeOrders || 0,
        activeCount: activeOrders.length,
        cancelledCount: filteredOrders.length - activeOrders.length,
        deliveredCount: deliveredOrders.length,
        deliveredRate,
        weightKg,
        discountTotal,
        avgOrderValue,
      },
      prevRevenueDeltaPct: deltaPct,
    };
  }, [orders, range, todayKey]);

  const selectedBucket = useMemo(() => {
    if (!selectedDateKey) return null;
    return tableRows.find((b) => b.dateKey === selectedDateKey) || null;
  }, [selectedDateKey, tableRows]);

  const handleExportCsv = () => {
    const headers = [
      'Ngày',
      'Tổng đơn',
      'Đơn hợp lệ',
      'Đã giao',
      'Chờ xác nhận',
      'Đã hủy',
      'Khối lượng (kg)',
      'Giảm voucher (VNĐ)',
      'Doanh thu (VNĐ)',
    ];
    const rows = tableRows.map((row) => [
      formatFullDateVi(row.dateKey),
      row.totalOrders,
      row.activeOrders,
      row.deliveredOrders,
      row.pendingOrders,
      row.cancelledOrders,
      Number(row.weightKg.toFixed(2)),
      row.discountTotal,
      row.revenue,
    ]);
    downloadCsv(`doanh-thu-trai-nam-${range}-${todayKey}.csv`, headers, rows);
  };

  return (
    <section className="space-y-6">
      {/* Toolbar: Range + Date Picker + Export */}
      <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-stone-500 mr-1">
            Khoảng thời gian
          </span>
          <div className="inline-flex items-center gap-1 p-1 bg-stone-100 rounded-xl">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setRange(opt.id);
                  setSelectedDateKey(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  range === opt.id
                    ? 'bg-emerald-800 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-2 h-10 px-3 bg-stone-50 border border-stone-200 rounded-xl text-xs font-semibold text-stone-600">
            <CalendarDays className="w-4 h-4 text-emerald-800 shrink-0" />
            <input
              type="date"
              value={selectedDateKey || ''}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedDateKey(val || null);
                if (val && range !== 'all') setRange('all');
              }}
              className="bg-transparent outline-none font-mono text-stone-900"
              aria-label="Chọn ngày xem doanh thu"
            />
          </label>
          {selectedDateKey && (
            <button
              type="button"
              onClick={() => setSelectedDateKey(null)}
              className="h-10 px-3 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-600 hover:text-stone-900 cursor-pointer"
            >
              Bỏ chọn ngày
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={tableRows.length === 0}
            className="h-10 px-4 rounded-xl border border-stone-200 bg-white hover:border-emerald-800 hover:text-emerald-800 text-xs font-bold text-stone-700 inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Xuất CSV</span>
          </button>
        </div>
      </div>

      {/* Period KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-stone-200 space-y-2">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-bold uppercase tracking-wider">Doanh thu kỳ này</span>
            <Wallet className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-stone-900">
            {formatCurrency(summary.revenue)}
          </p>
          <div className="flex items-center gap-1.5 text-xs text-stone-500">
            {prevRevenueDeltaPct !== null ? (
              <span
                className={`inline-flex items-center gap-0.5 font-mono font-bold ${
                  prevRevenueDeltaPct >= 0 ? 'text-emerald-800' : 'text-red-700'
                }`}
              >
                {prevRevenueDeltaPct >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" />
                )}
                {prevRevenueDeltaPct >= 0 ? '+' : ''}
                {prevRevenueDeltaPct}%
              </span>
            ) : null}
            <span className="truncate">
              Hôm nay: <strong className="font-mono text-stone-800">{formatCurrency(summary.todayRevenue)}</strong>
            </span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200 space-y-2">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-bold uppercase tracking-wider">Đơn hợp lệ</span>
            <ShoppingBag className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-stone-900">
            {summary.activeCount} đơn
          </p>
          <p className="text-xs text-stone-500 font-mono tabular-nums">
            Giao xong {summary.deliveredRate}% · Hủy {summary.cancelledCount}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200 space-y-2">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-bold uppercase tracking-wider">Khối lượng bán</span>
            <Scale className="w-4 h-4 text-stone-700" />
          </div>
          <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-stone-900">
            {formatKg(summary.weightKg)} kg
          </p>
          <p className="text-xs text-stone-500 font-mono tabular-nums">
            Hôm nay: {summary.todayOrders} đơn đặt
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200 space-y-2">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-bold uppercase tracking-wider">TB mỗi đơn</span>
            <BarChart3 className="w-4 h-4 text-amber-700" />
          </div>
          <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-stone-900">
            {formatCurrency(summary.avgOrderValue)}
          </p>
          <p className="text-xs text-stone-500 font-mono tabular-nums">
            Giảm voucher: {formatCurrency(summary.discountTotal)}
          </p>
        </div>
      </div>

      {/* Interactive Daily Revenue Bar Chart */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-stone-900">
              Biểu đồ doanh thu theo ngày
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Bấm vào một cột ngày để xem chi tiết các đơn trong ngày đó (không tính đơn đã hủy).
            </p>
          </div>
          <div className="text-xs font-mono text-stone-500 tabular-nums shrink-0">
            {chartData.length} ngày hiển thị
          </div>
        </div>

        {chartData.length === 0 ? (
          <div className="py-12 text-center text-sm text-stone-500">
            Chưa có dữ liệu đơn hàng trong khoảng thời gian đã chọn.
          </div>
        ) : (
          <div className="w-full h-72 sm:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 8, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E7E5E4" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#78716C', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={{ stroke: '#E7E5E4' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => (v >= 1000000 ? `${(v / 1000000).toFixed(1)}tr` : `${Math.round(v / 1000)}k`)}
                  tick={{ fill: '#78716C', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                />
                <Tooltip
                  cursor={{ fill: '#F5F5F4' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const d = payload[0].payload as DailyBucket;
                    return (
                      <div className="bg-white border border-stone-200 rounded-xl shadow-lg p-3 text-xs space-y-1">
                        <p className="font-bold text-stone-900 font-mono">
                          Ngày {formatFullDateVi(d.dateKey)}
                        </p>
                        <p className="text-emerald-800 font-mono font-bold text-sm tabular-nums">
                          {formatCurrency(d.revenue)}
                        </p>
                        <p className="text-stone-600 font-mono tabular-nums">
                          {d.activeOrders} đơn hợp lệ · {formatKg(d.weightKg)} kg
                        </p>
                        {d.discountTotal > 0 && (
                          <p className="text-amber-700 font-mono tabular-nums">
                            Voucher đã giảm: -{formatCurrency(d.discountTotal)}
                          </p>
                        )}
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="revenue"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={44}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const key = (entry as unknown as { dateKey?: string })?.dateKey;
                    if (key) {
                      setSelectedDateKey((prev) => (prev === key ? null : key));
                    }
                  }}
                >
                  {chartData.map((entry) => {
                    const isSelected = selectedDateKey === entry.dateKey;
                    const isToday = entry.dateKey === todayKey;
                    const fill = isSelected
                      ? '#1C1917'
                      : entry.revenue === 0
                      ? '#E7E5E4'
                      : isToday
                      ? '#047857'
                      : '#065F46';
                    return <Cell key={entry.dateKey} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Selected Day Drill-down Panel */}
      {selectedBucket && (
        <div className="bg-[#FAF9F6] border border-emerald-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Chi tiết ngày {formatFullDateVi(selectedBucket.dateKey)}
              </p>
              <p className="text-sm text-stone-700 mt-0.5 font-mono tabular-nums">
                Doanh thu <strong className="text-stone-900">{formatCurrency(selectedBucket.revenue)}</strong>
                {' · '}
                {selectedBucket.activeOrders} đơn hợp lệ
                {' · '}
                {formatKg(selectedBucket.weightKg)} kg
              </p>
            </div>
            <button
              type="button"
              onClick={() => onInspectDate(selectedBucket.dateKey)}
              className="h-9 px-4 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Quản lý đơn ngày này</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {selectedBucket.orders.length === 0 ? (
            <p className="text-xs text-stone-500">Không có đơn hàng nào trong ngày này.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {selectedBucket.orders.map((order) => {
                const st = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.pending;
                return (
                  <div
                    key={order.id}
                    className="bg-white border border-stone-200 rounded-xl p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-stone-900 truncate">
                        #{order.id.slice(-6).toUpperCase()} · {order.customerName || order.userName}
                      </p>
                      <p className="text-[11px] text-stone-500 truncate mt-0.5">
                        {order.itemsSummary || 'Đơn đặt nấm'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-mono font-bold text-stone-900 tabular-nums">
                        {formatCurrency(order.totalAmount)}
                      </p>
                      <p className={`text-[11px] font-semibold mt-0.5 ${st.badgeClass.split(' ')[1]}`}>
                        {st.label}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Daily Breakdown Table */}
      <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-2">
          <h3 className="font-display text-base sm:text-lg font-bold text-stone-900">
            Bảng tổng hợp doanh thu từng ngày
          </h3>
          <span className="text-xs text-stone-500">Mới nhất lên đầu</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-stone-50 border-b border-stone-200">
              <tr>
                <th className="px-5 py-3 text-xs font-bold uppercase tracking-wider text-stone-500">Ngày</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-stone-500">Số đơn</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-stone-500">Đã giao / Chờ / Hủy</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-stone-500">Khối lượng</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-stone-500">Giảm voucher</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-stone-500 text-right">Doanh thu</th>
                <th className="px-5 py-3 text-xs font-bold uppercase tracking-wider text-stone-500 text-right">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {tableRows.map((row) => {
                const isSelected = selectedDateKey === row.dateKey;
                return (
                  <tr
                    key={row.dateKey}
                    className={`transition-colors ${
                      isSelected ? 'bg-emerald-50/60' : 'hover:bg-stone-50/60'
                    }`}
                  >
                    <td className="px-5 py-3.5 font-mono font-bold text-stone-900 whitespace-nowrap">
                      {formatFullDateVi(row.dateKey)}
                      {row.dateKey === todayKey && (
                        <span className="ml-2 text-[11px] font-sans font-semibold text-emerald-800">
                          Hôm nay
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-stone-800">
                      {row.activeOrders}
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-xs text-stone-600 whitespace-nowrap">
                      <span className="text-emerald-800 font-bold">{row.deliveredOrders}</span>
                      {' / '}
                      <span className="text-amber-700 font-bold">{row.pendingOrders}</span>
                      {' / '}
                      <span className="text-red-700 font-bold">{row.cancelledOrders}</span>
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-stone-800 whitespace-nowrap">
                      {formatKg(row.weightKg)} kg
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-stone-600 whitespace-nowrap">
                      {row.discountTotal > 0 ? `-${formatCurrency(row.discountTotal)}` : '—'}
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums font-bold text-emerald-900 text-right whitespace-nowrap">
                      {formatCurrency(row.revenue)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectDate(row.dateKey)}
                        className="text-xs font-bold text-emerald-800 hover:underline cursor-pointer"
                      >
                        Xem đơn
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Status & Remaining Stock Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-stone-200 space-y-4">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="w-5 h-5 text-emerald-700" />
            <h2 className="font-display text-lg font-bold text-stone-900">
              Tình trạng đơn trong kỳ
            </h2>
          </div>
          <div className="space-y-3">
            {(Object.keys(ORDER_STATUS_META) as AdminOrder['status'][]).map((key) => {
              const count = periodOrders.filter((o) => o.status === key).length;
              const pct = periodOrders.length > 0 ? Math.round((count / periodOrders.length) * 100) : 0;
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-stone-700">
                    <span>{ORDER_STATUS_META[key].label}</span>
                    <span className="font-mono tabular-nums">
                      {count} đơn ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 bg-stone-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        key === 'cancelled'
                          ? 'bg-red-500'
                          : key === 'pending'
                          ? 'bg-amber-500'
                          : 'bg-emerald-700'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-stone-200 space-y-4">
          <div className="flex items-center gap-2.5">
            <Scale className="w-5 h-5 text-emerald-700" />
            <h2 className="font-display text-lg font-bold text-stone-900">
              Sản lượng còn lại hôm nay
            </h2>
          </div>
          <div className="space-y-3">
            {products.map((p) => {
              const total = Math.max(p.dailyHarvestQty ?? p.stock ?? 1, 1);
              const stock = p.stock ?? 0;
              const pct = Math.min(100, Math.round((stock / total) * 100));
              return (
                <div key={p.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-stone-700">
                    <span className="truncate pr-3">{p.name}</span>
                    <span className="font-mono tabular-nums shrink-0">
                      {formatKg(stock)} / {formatKg(p.dailyHarvestQty ?? stock)} {p.unit || 'kg'}
                    </span>
                  </div>
                  <div className="h-2 bg-stone-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        stock === 0 ? 'bg-red-500' : 'bg-emerald-700'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
