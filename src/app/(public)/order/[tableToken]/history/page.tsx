import { getOrderingMenuByToken } from "@/actions/qr-ordering";
import { OrderUnavailableView } from "@/components/qr-ordering/order-unavailable-view";
import { PublicOrderHistoryView } from "@/components/qr-ordering/public-order-history-view";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ tableToken: string }>;
};

export default async function PublicOrderHistoryPage({ params }: PageProps) {
  const { tableToken: raw } = await params;
  const tableToken = decodeURIComponent(raw);
  const result = await getOrderingMenuByToken(tableToken);

  if (!result.success) {
    return (
      <OrderUnavailableView
        title="Unable to open table"
        description={result.error.message}
      />
    );
  }

  const { restaurant, branch, table } = result.data;

  return (
    <PublicOrderHistoryView
      tableToken={tableToken}
      restaurantName={restaurant.name}
      restaurantLogo={restaurant.logo}
      branchName={branch.name}
      tableLabel={`${table.tableName} (${table.tableNumber})`}
      currency={restaurant.currency}
    />
  );
}
