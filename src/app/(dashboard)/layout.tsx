import type { ReactNode } from "react";
import { unstable_cache } from "next/cache";
import { DashboardLayout } from "@/components/layout";
import { requireAuth } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/database/connection";
import { RestaurantModel } from "@/models/restaurant";

const getCachedRestaurantName = unstable_cache(
  async (restaurantId: string): Promise<string | undefined> => {
    try {
      await connectToDatabase();
      const restaurant = await RestaurantModel.findById(restaurantId)
        .select("name")
        .lean();
      return restaurant?.name || undefined;
    } catch {
      return undefined;
    }
  },
  ["dashboard-restaurant-name"],
  { revalidate: 60 }
);

export default async function DashboardGroupLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireAuth();
  const restaurantName = session.user.restaurantId
    ? await getCachedRestaurantName(session.user.restaurantId)
    : undefined;

  return (
    <DashboardLayout restaurantName={restaurantName}>
      {children}
    </DashboardLayout>
  );
}
