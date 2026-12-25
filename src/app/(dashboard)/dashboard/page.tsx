import { auth } from "@/lib/auth/auth";
import { redirect } from "next/navigation";
import { DashboardView } from "@/features/dashboard/components/dashboard-view";
import { getDashboardData } from "@/features/dashboard/data/get-dashboard-data";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await auth();

  if (session?.user?.role === "super-admin") {
    redirect("/admin/restaurants");
  }

  const data = await getDashboardData(session?.user?.restaurantId);

  return <DashboardView data={data} />;
}
