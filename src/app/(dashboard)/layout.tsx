import type { ReactNode } from "react";
import { DashboardLayout } from "@/components/layout";
import { requireAuth } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/database/connection";
import { RestaurantModel } from "@/models/restaurant";

export default async function DashboardGroupLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireAuth();
  let restaurantName: string | undefined;

  if (session.user.restaurantId) {
    try {
      await connectToDatabase();
      const restaurant = await RestaurantModel.findById(
        session.user.restaurantId
      )
        .select("name")
        .lean();
      if (restaurant?.name) {
        restaurantName = restaurant.name;
      }
    } catch {
      // Fallback to default app name if restaurant lookup fails
    }
  }

  return (
    <DashboardLayout restaurantName={restaurantName}>
      {children}
    </DashboardLayout>
  );
}
