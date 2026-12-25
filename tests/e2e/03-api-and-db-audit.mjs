import fs from "node:fs";
import mongoose from "mongoose";

const base = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000";
const env = fs.readFileSync(".env.local", "utf8");
const mongoUri = env.match(/^MONGODB_URI=(.+)$/m)[1].trim();

async function run() {
  const report = {
    apiChecks: [],
    dbChecks: [],
  };

  // 1. Unauthenticated API checks
  const apiRoutes = [
    { path: "/api/health", expectStatus: 200 },
    { path: "/api/health/db", expectStatus: 200 },
    { path: "/api/version", expectStatus: 200 },
    { path: "/api/admin/analytics", expectStatus: [401, 403] },
    { path: "/api/admin/backups", expectStatus: [401, 403] },
    { path: "/api/admin/daily-closing", expectStatus: [401, 403] },
    { path: "/api/admin/notifications", expectStatus: [401, 403] },
    { path: "/api/admin/reports/preview", expectStatus: [401, 403] },
    { path: "/api/admin/templates", expectStatus: [401, 403] },
    { path: "/api/kitchen/events", expectStatus: [401, 403, 200] },
  ];

  for (const check of apiRoutes) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(`${base}${check.path}`, {
        signal: controller.signal,
      });
      clearTimeout(timer);
      const expected = Array.isArray(check.expectStatus)
        ? check.expectStatus
        : [check.expectStatus];
      report.apiChecks.push({
        path: check.path,
        status: res.status,
        pass: expected.includes(res.status),
      });
    } catch (err) {
      clearTimeout(timer);
      report.apiChecks.push({
        path: check.path,
        status: "ERR",
        pass: false,
        error: err.message,
      });
    }
  }

  // 2. Database consistency & relationships check
  await mongoose.connect(mongoUri, { dbName: "dineflow" });
  const db = mongoose.connection.db;

  const restaurant = await db
    .collection("restaurants")
    .findOne({ slug: "sunset-bistro" });
  const rId = restaurant?._id;

  const [
    branchesCount,
    tablesCount,
    categoriesCount,
    menuItemsCount,
    orders,
    bills,
    payments,
    customersCount,
    vendorsCount,
    purchasesCount,
  ] = await Promise.all([
    db
      .collection("branches")
      .countDocuments({ $or: [{ restaurantId: rId }, { restaurantId: String(rId) }], isDeleted: false }),
    db
      .collection("restaurant_tables")
      .countDocuments({ restaurantId: rId, isDeleted: false }),
    db
      .collection("categories")
      .countDocuments({ restaurantId: rId, isDeleted: false }),
    db
      .collection("menu_items")
      .countDocuments({ restaurantId: rId, isDeleted: false }),
    db
      .collection("orders")
      .find({ restaurantId: rId, isDeleted: false })
      .toArray(),
    db
      .collection("bills")
      .find({ restaurantId: rId, isDeleted: false })
      .toArray(),
    db
      .collection("payments")
      .find({ restaurantId: rId, isDeleted: false })
      .toArray(),
    db
      .collection("customers")
      .countDocuments({ restaurantId: rId, isDeleted: false }),
    db
      .collection("vendors")
      .countDocuments({ restaurantId: rId, isDeleted: false }),
    db
      .collection("purchases")
      .countDocuments({ restaurantId: rId, isDeleted: false }),
  ]);

  const paidOrders = orders.filter((o) => o.paymentStatus === "paid");
  const ordersWithoutBills = orders.filter(
    (o) => !bills.some((b) => String(b.orderId) === String(o._id))
  );

  report.dbChecks.push({
    restaurantId: String(rId),
    branchesCount,
    tablesCount,
    categoriesCount,
    menuItemsCount,
    ordersCount: orders.length,
    paidOrdersCount: paidOrders.length,
    billsCount: bills.length,
    paymentsCount: payments.length,
    ordersWithoutBillsCount: ordersWithoutBills.length,
    customersCount,
    vendorsCount,
    purchasesCount,
  });

  await mongoose.disconnect();
  console.log(JSON.stringify(report, null, 2));
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
