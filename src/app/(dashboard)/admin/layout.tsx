import type { ReactNode } from "react";
import { auth } from "@/lib/auth/auth";
import { AdminGuard } from "@/components/auth/admin-guard";
import { AuthError } from "@/components/auth/auth-error";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await auth();

  if (session?.user?.role !== "super-admin") {
    return <AuthError code="forbidden" />;
  }

  return (
    <AdminGuard fallback={<AuthError code="forbidden" />}>
      {children}
    </AdminGuard>
  );
}
