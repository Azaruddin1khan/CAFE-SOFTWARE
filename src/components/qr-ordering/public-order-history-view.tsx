"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock, LogOut, Receipt, RefreshCw } from "lucide-react";
import { PublicOrderShell } from "@/components/qr-ordering/public-order-shell";
import {
  GuestOtpLoginCard,
  type GuestCustomerSession,
} from "@/components/qr-ordering/guest-otp-login-card";
import { DsBadge } from "@/components/badges/ds-badge";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import {
  PUBLIC_ORDER_STATUS_LABELS,
  buildPublicOrderPath,
  buildPublicOrderStatusPath,
} from "@/config/qr-ordering";
import type { RestaurantOrderStatus } from "@/types/order";

type HistoryOrder = {
  id: string;
  orderNumber: string;
  status: RestaurantOrderStatus;
  paymentStatus: string;
  grandTotal: number;
  items: Array<{ name: string; quantity: number; price: number }>;
  trackingToken: string | null;
  createdAt: string;
};

type PublicOrderHistoryViewProps = {
  tableToken: string;
  restaurantName: string;
  restaurantLogo?: string;
  branchName: string;
  tableLabel: string;
  currency: string;
};

function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

const statusVariant: Record<
  string,
  "info" | "warning" | "success" | "secondary" | "danger"
> = {
  pending: "info",
  confirmed: "info",
  preparing: "warning",
  ready: "success",
  served: "success",
  completed: "secondary",
  cancelled: "danger",
};

export function PublicOrderHistoryView({
  tableToken,
  restaurantName,
  restaurantLogo,
  branchName,
  tableLabel,
  currency,
}: PublicOrderHistoryViewProps) {
  const [loading, setLoading] = useState(true);
  const [customer, setCustomer] = useState<Omit<GuestCustomerSession, "id" | "restaurantId"> | null>(null);
  const [orders, setOrders] = useState<HistoryOrder[]>([]);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/public/order/history?tableToken=${encodeURIComponent(tableToken)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (data.authenticated && data.customer) {
        setCustomer(data.customer);
        setOrders(Array.isArray(data.orders) ? data.orders : []);
      } else {
        setCustomer(null);
        setOrders([]);
      }
    } catch {
      // Keep current state on transient error
    } finally {
      setLoading(false);
    }
  }, [tableToken]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  async function handleLogout() {
    await fetch("/api/public/order/auth", { method: "DELETE" });
    setCustomer(null);
    setOrders([]);
  }

  return (
    <PublicOrderShell
      tableToken={tableToken}
      restaurantName={restaurantName}
      restaurantLogo={restaurantLogo}
      branchName={branchName}
      tableLabel={tableLabel}
      currency={currency}
      active="history"
    >
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-2xl border border-border/60 bg-card/60"
            />
          ))}
        </div>
      ) : !customer ? (
        <div className="mx-auto max-w-md pt-2">
          <GuestOtpLoginCard
            tableToken={tableToken}
            title="Login to view your orders"
            subtitle="Enter your name and phone number once to see all your past and live orders."
            onSuccess={() => {
              loadHistory();
            }}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card p-4 shadow-sm">
            <div>
              <p className="text-sm font-semibold">{customer.name}</p>
              <p className="text-xs text-muted-foreground">{customer.phone}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={loadHistory}
                className="rounded-xl"
              >
                <RefreshCw className="mr-1.5 size-3.5" />
                Refresh
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="rounded-xl text-muted-foreground"
              >
                <LogOut className="mr-1.5 size-3.5" />
                Logout
              </Button>
            </div>
          </div>

          {orders.length === 0 ? (
            <EmptyState
              icon={<Receipt className="size-6" />}
              title="No orders yet"
              description="Orders you place with this phone number will appear here."
              action={
                <Link href={buildPublicOrderPath(tableToken)}>
                  <Button className="rounded-xl">Browse menu</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {orders.map((order) => (
                <article
                  key={order.id}
                  className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm transition-colors hover:border-primary/40"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">{order.orderNumber}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="size-3" />
                        {new Date(order.createdAt).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <DsBadge
                        variant={statusVariant[order.status] ?? "info"}
                        size="sm"
                      >
                        {PUBLIC_ORDER_STATUS_LABELS[order.status] ?? order.status}
                      </DsBadge>
                      <span className="text-sm font-semibold">
                        {formatMoney(order.grandTotal, currency)}
                      </span>
                    </div>
                  </div>

                  <ul className="mt-3 space-y-1 border-t border-border/60 pt-2.5 text-xs text-muted-foreground">
                    {order.items.map((item, idx) => (
                      <li key={idx} className="flex justify-between">
                        <span>
                          {item.quantity}× {item.name}
                        </span>
                        <span>
                          {formatMoney(item.price * item.quantity, currency)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {order.trackingToken ? (
                    <div className="mt-3 flex justify-end">
                      <Link
                        href={buildPublicOrderStatusPath(order.trackingToken)}
                      >
                        <Button
                          variant="outline"
                          size="sm"
                          className="rounded-xl text-xs"
                        >
                          Track live status
                          <ArrowRight className="ml-1.5 size-3.5" />
                        </Button>
                      </Link>
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </PublicOrderShell>
  );
}
