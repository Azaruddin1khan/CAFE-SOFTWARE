import { connectToDatabase } from "@/lib/database/connection";
import { CustomerModel } from "@/models/customer";
import { MenuItemModel } from "@/models/menu-item";
import { OrderModel } from "@/models/order";
import { RestaurantModel } from "@/models/restaurant";
import { RestaurantTableModel } from "@/models/restaurant-table";
import { formatCurrency } from "@/utils/format";
import type {
  DashboardStat,
  KitchenActivityItem,
  OrderStatus,
  PopularMenuItem,
  RecentOrder,
  SalesPeriod,
  TodaySummaryItem,
} from "@/types";

export type DashboardData = {
  restaurantName: string;
  stats: DashboardStat[];
  salesBarsByPeriod: Record<SalesPeriod, number[]>;
  todaySummary: TodaySummaryItem[];
  recentOrders: RecentOrder[];
  popularMenuItems: PopularMenuItem[];
  kitchenActivity: KitchenActivityItem[];
};

const EMPTY_BARS: Record<SalesPeriod, number[]> = {
  today: Array(8).fill(0),
  week: Array(7).fill(0),
  month: Array(12).fill(0),
  year: Array(12).fill(0),
};

function computeTrend(
  current: number,
  previous: number,
  label: string
): DashboardStat["trend"] {
  if (current === 0 && previous === 0) {
    return { value: 0, direction: "neutral", label };
  }
  if (previous === 0) {
    return { value: 100, direction: "up", label };
  }
  const pct = Number((((current - previous) / previous) * 100).toFixed(1));
  if (pct === 0) {
    return { value: 0, direction: "neutral", label };
  }
  return {
    value: Math.abs(pct),
    direction: pct > 0 ? "up" : "down",
    label,
  };
}

function mapOrderStatus(status: string): OrderStatus {
  if (status === "confirmed") return "preparing";
  if (status === "served") return "completed";
  if (
    status === "pending" ||
    status === "preparing" ||
    status === "ready" ||
    status === "completed" ||
    status === "cancelled"
  ) {
    return status;
  }
  return "pending";
}

function formatRelativeTime(date: Date | string): string {
  const diffMs = Math.max(0, Date.now() - new Date(date).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function normalizeBars(buckets: number[]): number[] {
  const max = Math.max(...buckets, 0);
  if (max === 0) return buckets.map(() => 0);
  return buckets.map((v) => (v === 0 ? 0 : Math.max(8, Math.round((v / max) * 100))));
}

function mapKitchenTone(status: string): KitchenActivityItem["tone"] {
  if (status === "ready" || status === "completed" || status === "served") {
    return "success";
  }
  if (status === "preparing" || status === "confirmed") {
    return "primary";
  }
  if (status === "pending") {
    return "warning";
  }
  return "muted";
}

function mapKitchenLabel(status: string): string {
  switch (status) {
    case "pending":
      return "placed";
    case "confirmed":
      return "confirmed";
    case "preparing":
      return "in preparation";
    case "ready":
      return "ready for pickup";
    case "served":
      return "served";
    case "completed":
      return "completed";
    case "cancelled":
      return "cancelled";
    default:
      return status;
  }
}

export async function getDashboardData(
  restaurantId?: string | null
): Promise<DashboardData> {
  if (!restaurantId) {
    return {
      restaurantName: "DineFlow",
      stats: [
        {
          id: "revenue",
          title: "Revenue",
          value: formatCurrency(0, "INR"),
          description: "Total sales today",
          accent: "primary",
          trend: { value: 0, direction: "neutral", label: "vs yesterday" },
        },
        {
          id: "orders",
          title: "Today's Orders",
          value: "0",
          description: "Orders placed today",
          accent: "success",
          trend: { value: 0, direction: "neutral", label: "vs yesterday" },
        },
        {
          id: "tables",
          title: "Occupied Tables",
          value: "0/0",
          description: "Currently occupied",
          accent: "warning",
          trend: { value: 0, direction: "neutral", label: "occupancy steady" },
        },
        {
          id: "customers",
          title: "Customers",
          value: "0",
          description: "Active customers",
          accent: "danger",
          trend: { value: 0, direction: "neutral", label: "vs last month" },
        },
      ],
      salesBarsByPeriod: EMPTY_BARS,
      todaySummary: [
        { id: "revenue", label: "Total Revenue", value: formatCurrency(0, "INR") },
        { id: "orders", label: "Total Orders", value: "0" },
        { id: "aov", label: "Average Order Value", value: formatCurrency(0, "INR") },
        { id: "tables", label: "Active Tables", value: "0" },
        { id: "pending", label: "Pending Bills", value: "0" },
      ],
      recentOrders: [],
      popularMenuItems: [],
      kitchenActivity: [],
    };
  }

  await connectToDatabase();

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const startOfYear = new Date(now.getFullYear(), 0, 1);

  const scope = { restaurantId, isDeleted: { $ne: true } };

  const [
    restaurant,
    tables,
    totalCustomers,
    lastMonthCustomers,
    yearOrders,
    recentOrderDocs,
    menuItemDocs,
  ] = await Promise.all([
    RestaurantModel.findById(restaurantId).select("name currency").lean(),
    RestaurantTableModel.find(scope).select("status tableNumber tableName").lean(),
    CustomerModel.countDocuments({ ...scope, createdAt: { $gte: startOfMonth } }),
    CustomerModel.countDocuments({
      ...scope,
      createdAt: { $gte: startOfLastMonth, $lt: startOfMonth },
    }),
    OrderModel.find({
      ...scope,
      createdAt: { $gte: startOfYear },
      status: { $ne: "cancelled" },
    })
      .select("grandTotal status paymentStatus items createdAt")
      .lean(),
    OrderModel.find(scope)
      .sort({ createdAt: -1 })
      .limit(10)
      .select("orderNumber tableId customerId items grandTotal status createdAt")
      .lean(),
    MenuItemModel.find({ ...scope, isAvailable: true })
      .limit(5)
      .select("name price")
      .lean(),
  ]);

  const restaurantName = restaurant?.name || "Restaurant";
  const currency = restaurant?.currency || "INR";

  const totalTablesCount = tables.length;
  const occupiedTablesCount = tables.filter((t) => t.status === "occupied").length;
  const tableMap = new Map(
    tables.map((t) => [String(t._id), t.tableName || t.tableNumber || "Table"])
  );

  const todayOrders = yearOrders.filter(
    (o) => new Date(o.createdAt) >= startOfToday
  );
  const yesterdayOrders = yearOrders.filter((o) => {
    const d = new Date(o.createdAt);
    return d >= startOfYesterday && d < startOfToday;
  });

  const todayRevenue = todayOrders.reduce((sum, o) => sum + (o.grandTotal ?? 0), 0);
  const yesterdayRevenue = yesterdayOrders.reduce(
    (sum, o) => sum + (o.grandTotal ?? 0),
    0
  );
  const todayOrderCount = todayOrders.length;
  const yesterdayOrderCount = yesterdayOrders.length;
  const avgOrderValue = todayOrderCount > 0 ? todayRevenue / todayOrderCount : 0;
  const pendingBillsCount = yearOrders.filter(
    (o) => o.paymentStatus === "pending" || o.paymentStatus === "partially-paid"
  ).length;

  const stats: DashboardStat[] = [
    {
      id: "revenue",
      title: "Revenue",
      value: formatCurrency(todayRevenue, currency),
      description: "Total sales today",
      accent: "primary",
      trend: computeTrend(todayRevenue, yesterdayRevenue, "vs yesterday"),
    },
    {
      id: "orders",
      title: "Today's Orders",
      value: String(todayOrderCount),
      description: "Orders placed today",
      accent: "success",
      trend: computeTrend(todayOrderCount, yesterdayOrderCount, "vs yesterday"),
    },
    {
      id: "tables",
      title: "Occupied Tables",
      value: `${occupiedTablesCount}/${totalTablesCount}`,
      description: "Currently occupied",
      accent: "warning",
      trend: {
        value: totalTablesCount > 0 ? Math.round((occupiedTablesCount / totalTablesCount) * 100) : 0,
        direction: "neutral",
        label: "occupancy",
      },
    },
    {
      id: "customers",
      title: "Customers",
      value: String(totalCustomers),
      description: "New this month",
      accent: "danger",
      trend: computeTrend(totalCustomers, lastMonthCustomers, "vs last month"),
    },
  ];

  // Sales chart buckets
  const todayBuckets = Array(8).fill(0);
  for (const o of todayOrders) {
    const hour = new Date(o.createdAt).getHours();
    todayBuckets[Math.min(7, Math.floor(hour / 3))] += o.grandTotal ?? 0;
  }

  const weekBuckets = Array(7).fill(0);
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setDate(startOfWeek.getDate() - 6);
  for (const o of yearOrders) {
    const d = new Date(o.createdAt);
    if (d >= startOfWeek) {
      const idx = Math.min(
        6,
        Math.max(0, Math.floor((d.getTime() - startOfWeek.getTime()) / 86400000))
      );
      weekBuckets[idx] += o.grandTotal ?? 0;
    }
  }

  const monthBuckets = Array(12).fill(0);
  const yearBuckets = Array(12).fill(0);
  for (const o of yearOrders) {
    const d = new Date(o.createdAt);
    yearBuckets[d.getMonth()] += o.grandTotal ?? 0;
    if (d >= startOfMonth) {
      const bucketIdx = Math.min(11, Math.floor((d.getDate() - 1) / 3));
      monthBuckets[bucketIdx] += o.grandTotal ?? 0;
    }
  }

  const salesBarsByPeriod: Record<SalesPeriod, number[]> = {
    today: normalizeBars(todayBuckets),
    week: normalizeBars(weekBuckets),
    month: normalizeBars(monthBuckets),
    year: normalizeBars(yearBuckets),
  };

  const todaySummary: TodaySummaryItem[] = [
    { id: "revenue", label: "Total Revenue", value: formatCurrency(todayRevenue, currency) },
    { id: "orders", label: "Total Orders", value: String(todayOrderCount) },
    { id: "aov", label: "Average Order Value", value: formatCurrency(avgOrderValue, currency) },
    { id: "tables", label: "Active Tables", value: String(occupiedTablesCount) },
    { id: "pending", label: "Pending Bills", value: String(pendingBillsCount) },
  ];

  const recentOrders: RecentOrder[] = recentOrderDocs.map((o) => ({
    id: String(o._id),
    orderNumber: o.orderNumber,
    customer: o.customerId ? "Registered Customer" : "Walk-in",
    table: o.tableId ? tableMap.get(String(o.tableId)) ?? "Table" : "Takeaway",
    items: Array.isArray(o.items) ? o.items.length : 0,
    total: o.grandTotal ?? 0,
    status: mapOrderStatus(o.status),
    time: formatRelativeTime(o.createdAt),
  }));

  const kitchenActivity: KitchenActivityItem[] = recentOrderDocs
    .slice(0, 5)
    .map((o) => ({
      id: String(o._id),
      orderNumber: o.orderNumber,
      statusLabel: mapKitchenLabel(o.status),
      time: formatRelativeTime(o.createdAt),
      tone: mapKitchenTone(o.status),
    }));

  // Aggregate popular menu items from orders; fall back to available menu items
  const itemCounts = new Map<string, { name: string; orders: number; price: number }>();
  for (const o of yearOrders) {
    if (!Array.isArray(o.items)) continue;
    for (const line of o.items) {
      const key = line.menuItemId ? String(line.menuItemId) : line.name;
      const existing = itemCounts.get(key);
      if (existing) {
        existing.orders += line.quantity ?? 1;
      } else {
        itemCounts.set(key, {
          name: line.name,
          orders: line.quantity ?? 1,
          price: line.price ?? 0,
        });
      }
    }
  }

  let popularMenuItems: PopularMenuItem[] = Array.from(itemCounts.entries())
    .sort((a, b) => b[1].orders - a[1].orders)
    .slice(0, 5)
    .map(([id, item]) => ({
      id,
      name: item.name,
      category: "Menu",
      orders: item.orders,
      price: formatCurrency(item.price, currency),
    }));

  if (popularMenuItems.length === 0 && menuItemDocs.length > 0) {
    popularMenuItems = menuItemDocs.map((m) => ({
      id: String(m._id),
      name: m.name,
      category: "Menu",
      orders: 0,
      price: formatCurrency((m as { price?: number }).price ?? 0, currency),
    }));
  }

  return {
    restaurantName,
    stats,
    salesBarsByPeriod,
    todaySummary,
    recentOrders,
    popularMenuItems,
    kitchenActivity,
  };
}
