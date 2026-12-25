import { DataTable, type ColumnDef } from "@/components/tables/data-table";
import { AppCard } from "@/components/cards/app-card";
import { OrderStatusBadge } from "@/components/common/order-status-badge";
import { formatCurrency } from "@/utils/format";
import type { RecentOrder } from "@/types";

const columns: ColumnDef<RecentOrder>[] = [
  {
    key: "orderNumber",
    header: "Order ID",
    cell: (row) => <span className="font-medium">{row.orderNumber}</span>,
  },
  {
    key: "customer",
    header: "Customer",
    cell: (row) => row.customer,
  },
  {
    key: "table",
    header: "Table",
    cell: (row) => row.table,
  },
  {
    key: "total",
    header: "Amount",
    cell: (row) => formatCurrency(row.total, "INR"),
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <OrderStatusBadge status={row.status} />,
  },
  {
    key: "time",
    header: "Time",
    className: "text-muted-foreground",
    cell: (row) => row.time,
  },
];

type RecentOrdersTableProps = {
  orders?: RecentOrder[];
};

export function RecentOrdersTable({ orders = [] }: RecentOrdersTableProps) {
  return (
    <AppCard
      title="Recent Orders"
      description="Latest activity across the floor"
      contentClassName="pt-0"
      className="shadow-sm"
    >
      {orders.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          No orders yet. Orders placed from POS or QR will appear here.
        </p>
      ) : (
        <DataTable
          columns={columns}
          data={orders}
          getRowKey={(row) => row.id}
          className="border-0"
        />
      )}
    </AppCard>
  );
}
