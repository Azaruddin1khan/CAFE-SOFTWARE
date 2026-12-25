import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";

type DashboardLayoutProps = {
  children: ReactNode;
  restaurantName?: string;
};

/**
 * Dashboard shell wrapper: Sidebar + Navbar + Main content.
 */
export function DashboardLayout({ children, restaurantName }: DashboardLayoutProps) {
  return <AppShell restaurantName={restaurantName}>{children}</AppShell>;
}
