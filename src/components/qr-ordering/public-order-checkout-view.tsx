"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { CheckCircle2, LogOut } from "lucide-react";
import { PublicOrderShell } from "@/components/qr-ordering/public-order-shell";
import {
  GuestOtpLoginCard,
  type GuestCustomerSession,
} from "@/components/qr-ordering/guest-otp-login-card";
import { AppCard } from "@/components/cards/app-card";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createGuestOrder } from "@/actions/qr-ordering";
import {
  buildPublicOrderPath,
  buildPublicOrderStatusPath,
} from "@/config/qr-ordering";
import { createGuestOrderSchema } from "@/lib/validators/qr-ordering";
import { displaySummary, useGuestCartStore } from "@/store/guest-cart-store";
import { toast } from "@/store/toast-store";

type PublicOrderCheckoutViewProps = {
  tableToken: string;
  restaurantName: string;
  restaurantLogo?: string;
  branchName: string;
  tableLabel: string;
  currency: string;
};

function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "INR",
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

function createIdempotencyKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function PublicOrderCheckoutView({
  tableToken,
  restaurantName,
  restaurantLogo,
  branchName,
  tableLabel,
  currency,
}: PublicOrderCheckoutViewProps) {
  const router = useRouter();
  const items = useGuestCartStore((state) => state.items);
  const notes = useGuestCartStore((state) => state.notes);
  const clear = useGuestCartStore((state) => state.clear);
  const setLastTrackingToken = useGuestCartStore(
    (state) => state.setLastTrackingToken
  );
  const summary = useMemo(() => displaySummary(items), [items]);
  const [isPending, startTransition] = useTransition();
  const [idempotencyKey] = useState(() => createIdempotencyKey());
  const [guestCustomer, setGuestCustomer] = useState<GuestCustomerSession | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  const form = useForm({
    defaultValues: {
      guestName: "",
      guestPhone: "",
      guestEmail: "",
      notes,
      paymentPlaceholder: "pay-later" as const,
    },
  });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/public/order/auth", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data?.authenticated && data?.customer) {
          setGuestCustomer(data.customer);
          form.setValue("guestName", data.customer.name);
          form.setValue("guestPhone", data.customer.phone);
        }
        setAuthLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setAuthLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [form]);

  async function handleGuestLogout() {
    await fetch("/api/public/order/auth", { method: "DELETE" });
    setGuestCustomer(null);
    form.setValue("guestName", "");
    form.setValue("guestPhone", "");
  }

  const linePayload = useMemo(
    () =>
      items.map((item) => ({
        key: item.key,
        menuItemId: item.menuItemId ?? "",
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        notes: item.notes,
        isVeg: item.isVeg,
        image: item.image,
        customizations: item.customizations ?? [],
      })),
    [items]
  );

  if (items.length === 0) {
    return (
      <PublicOrderShell
        tableToken={tableToken}
        restaurantName={restaurantName}
        restaurantLogo={restaurantLogo}
        branchName={branchName}
        tableLabel={tableLabel}
        currency={currency}
        active="checkout"
      >
        <EmptyState
          title="Nothing to checkout"
          description="Add items to your cart first."
          action={
            <Link href={buildPublicOrderPath(tableToken)}>
              <Button className="rounded-xl">Browse menu</Button>
            </Link>
          }
        />
      </PublicOrderShell>
    );
  }

  return (
    <PublicOrderShell
      tableToken={tableToken}
      restaurantName={restaurantName}
      restaurantLogo={restaurantLogo}
      branchName={branchName}
      tableLabel={tableLabel}
      currency={currency}
      active="checkout"
    >
      <form
        className="space-y-4"
        onSubmit={form.handleSubmit((values) => {
          if (!guestCustomer) {
            toast.error("Please verify your name & phone number with OTP first");
            return;
          }
          const payload = {
            tableToken,
            guestName: guestCustomer.name,
            guestPhone: guestCustomer.phone,
            guestEmail: "",
            notes: values.notes,
            paymentPlaceholder: values.paymentPlaceholder,
            idempotencyKey,
            items: linePayload,
          };
          const parsed = createGuestOrderSchema.safeParse(payload);
          if (!parsed.success) {
            toast.error(parsed.error.issues[0]?.message ?? "Invalid checkout");
            return;
          }
          startTransition(async () => {
            const result = await createGuestOrder(parsed.data);
            if (!result.success) {
              toast.error(result.error.message);
              return;
            }
            const confirmation = result.data.confirmation;
            clear();
            setLastTrackingToken(confirmation.trackingToken);
            toast.success("Order placed", confirmation.orderNumber);
            router.push(
              `${buildPublicOrderPath(tableToken, "confirmation")}?token=${encodeURIComponent(confirmation.trackingToken)}`
            );
            router.refresh();
          });
        })}
      >
        {!authLoaded ? (
          <div className="h-32 animate-pulse rounded-2xl border border-border/60 bg-card/60" />
        ) : !guestCustomer ? (
          <GuestOtpLoginCard
            tableToken={tableToken}
            title="Verify with Name & Phone"
            subtitle="One-time OTP login — next time you scan, you stay logged in automatically."
            onSuccess={(customer) => {
              setGuestCustomer(customer);
              form.setValue("guestName", customer.name);
              form.setValue("guestPhone", customer.phone);
            }}
          />
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="text-sm font-semibold">{guestCustomer.name}</p>
                <p className="text-xs text-muted-foreground">
                  Verified · {guestCustomer.phone}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleGuestLogout}
              className="rounded-xl text-xs text-muted-foreground"
            >
              <LogOut className="mr-1.5 size-3.5" />
              Switch
            </Button>
          </div>
        )}

        <AppCard
          title="Order options"
          contentClassName="grid gap-3 sm:grid-cols-2"
        >
          <label className="space-y-1 text-sm sm:col-span-2">
            <span className="font-medium">Payment method</span>
            <select
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
              {...form.register("paymentPlaceholder")}
            >
              <option value="pay-later">Pay later</option>
              <option value="counter">Pay at counter</option>
              <option value="online">Pay Online (UPI / Card)</option>
            </select>
          </label>
          <label className="space-y-1 text-sm sm:col-span-2">
            <span className="font-medium">Order notes</span>
            <Input
              className="rounded-xl"
              placeholder="Less spicy, extra napkins..."
              {...form.register("notes")}
            />
          </label>
        </AppCard>

        <AppCard title="Review" contentClassName="space-y-2 text-sm">
          <p className="text-muted-foreground">
            Table {tableLabel} · {branchName}
          </p>
          {items.map((item) => (
            <div key={item.key} className="flex justify-between gap-3">
              <span>
                {item.quantity}× {item.name}
              </span>
              <span>{formatMoney(item.price * item.quantity, currency)}</span>
            </div>
          ))}
          <div className="flex justify-between border-t border-border pt-2 font-semibold">
            <span>Estimated total</span>
            <span>{formatMoney(summary.grandTotal, currency)}</span>
          </div>
        </AppCard>

        <Button
          type="submit"
          className="h-11 w-full rounded-xl font-medium"
          disabled={isPending || !guestCustomer}
        >
          {isPending
            ? "Placing order…"
            : !guestCustomer
              ? "Verify OTP above to Place Order"
              : "Place order"}
        </Button>

        <p className="text-center text-xs text-muted-foreground">
          After placing, you can track status at{" "}
          <span className="font-medium">
            {buildPublicOrderStatusPath("your-token")}
          </span>
        </p>
      </form>
    </PublicOrderShell>
  );
}
