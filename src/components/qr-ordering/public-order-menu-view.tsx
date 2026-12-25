"use client";

import { useMemo, useState } from "react";
import { Minus, Plus, Search, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { PublicOrderShell } from "@/components/qr-ordering/public-order-shell";
import { OrderItemSheet } from "@/components/qr-ordering/order-item-sheet";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { buildPublicOrderPath } from "@/config/qr-ordering";
import { displaySummary, useGuestCartStore } from "@/store/guest-cart-store";
import { toast } from "@/store/toast-store";
import { cn } from "@/lib/utils";
import type { PublicOrderingPayload } from "@/types/qr-ordering";
import type { MenuItem } from "@/types/menu-item";

type PublicOrderMenuViewProps = {
  payload: PublicOrderingPayload;
};

function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

function displayPrice(item: MenuItem) {
  return item.discountPrice ?? item.price;
}

export function PublicOrderMenuView({ payload }: PublicOrderMenuViewProps) {
  const addItem = useGuestCartStore((state) => state.addItem);
  const increase = useGuestCartStore((state) => state.increase);
  const decrease = useGuestCartStore((state) => state.decrease);
  const items = useGuestCartStore((state) => state.items);
  const itemCount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );
  const summary = useMemo(() => displaySummary(items), [items]);
  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);

  const tableLabel = `${payload.table.tableName} (${payload.table.tableNumber})`;
  const currency = payload.restaurant.currency;

  const filteredItems = useMemo(() => {
    const query = q.trim().toLowerCase();
    return payload.items.filter((item) => {
      if (categoryId && item.categoryId !== categoryId) return false;
      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        item.shortDescription.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.tags.some((tag) => tag.toLowerCase().includes(query))
      );
    });
  }, [payload.items, categoryId, q]);

  const grouped = useMemo(() => {
    const map = new Map<string, MenuItem[]>();
    for (const item of filteredItems) {
      const key = item.categoryId || "other";
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return map;
  }, [filteredItems]);

  function handleQuickAdd(item: MenuItem) {
    if (!item.isAvailable) return;
    if ((item.customizationGroups?.length ?? 0) > 0) {
      setSelectedItem(item);
      return;
    }
    addItem({
      menuItemId: item.id,
      name: item.name,
      price: displayPrice(item),
      isVeg: item.isVeg,
      image: item.image,
      customizations: [],
    });
    toast.success("Added to cart", item.name);
  }

  return (
    <PublicOrderShell
      tableToken={payload.tableToken}
      restaurantName={payload.restaurant.name}
      restaurantLogo={payload.restaurant.logo}
      branchName={payload.branch.name}
      tableLabel={tableLabel}
      currency={currency}
      active="menu"
    >
      <div className="space-y-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search this menu…"
            className="rounded-xl pl-9"
            aria-label="Search menu"
          />
        </div>

        <div className="sticky top-[7.25rem] z-20 -mx-4 border-b border-border/60 bg-background/95 px-4 py-2 backdrop-blur md:top-[6.5rem]">
          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              className={cn(
                "shrink-0 rounded-full px-3 py-1.5 text-xs font-medium",
                !categoryId
                  ? "bg-foreground text-background"
                  : "bg-muted text-muted-foreground"
              )}
              onClick={() => setCategoryId("")}
            >
              All
            </button>
            {payload.categories.map((category) => (
              <button
                key={category.id}
                type="button"
                className={cn(
                  "shrink-0 rounded-full px-3 py-1.5 text-xs font-medium",
                  categoryId === category.id
                    ? "bg-foreground text-background"
                    : "bg-muted text-muted-foreground"
                )}
                onClick={() => setCategoryId(category.id)}
              >
                {category.name}
              </button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <EmptyState
            title="No matching items"
            description="Try another category or search term."
          />
        ) : (
          [...grouped.entries()].map(([catId, catItems]) => {
            const category = payload.categories.find((c) => c.id === catId);
            return (
              <section key={catId} className="space-y-3">
                <div className="flex items-center gap-3">
                  <h2 className="shrink-0 text-base font-bold tracking-tight">
                    {category?.name ?? "Menu"}
                  </h2>
                  <div className="h-px flex-1 bg-border/80" />
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {catItems.map((item) => {
                    const price = displayPrice(item);
                    const cartLine = items.find(
                      (c) =>
                        c.menuItemId === item.id &&
                        (!c.customizations || c.customizations.length === 0)
                    );
                    const qtyInCart = cartLine?.quantity ?? 0;

                    return (
                      <article
                        key={item.id}
                        className="group flex flex-col rounded-2xl border border-border/80 bg-card p-2 shadow-sm transition-all duration-150 hover:border-primary/40 hover:shadow-md"
                      >
                        <div className="relative">
                          <button
                            type="button"
                            className="block w-full overflow-hidden rounded-xl bg-muted/60 text-left"
                            onClick={() => setSelectedItem(item)}
                          >
                            <div className="aspect-[4/3] w-full">
                              {item.image ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={item.image}
                                  alt={item.name}
                                  className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="flex size-full items-center justify-center bg-gradient-to-br from-primary/10 via-muted/60 to-accent/20 text-primary/70">
                                  <UtensilsCrossed
                                    className="size-8 stroke-[1.5]"
                                    aria-hidden
                                  />
                                </div>
                              )}
                            </div>
                          </button>

                          {!item.isAvailable ? (
                            <span className="absolute bottom-2 right-2 rounded-lg bg-muted px-2 py-1 text-[10px] font-semibold text-muted-foreground shadow">
                              Sold out
                            </span>
                          ) : qtyInCart > 0 && cartLine ? (
                            <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-lg bg-primary px-1.5 py-1 text-primary-foreground shadow-md">
                              <button
                                type="button"
                                aria-label={`Decrease ${item.name}`}
                                onClick={() => decrease(cartLine.key)}
                                className="flex size-5 items-center justify-center rounded hover:bg-primary-foreground/20"
                              >
                                <Minus className="size-3" />
                              </button>
                              <span className="min-w-4 text-center text-xs font-bold">
                                {qtyInCart}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase ${item.name}`}
                                onClick={() => increase(cartLine.key)}
                                className="flex size-5 items-center justify-center rounded hover:bg-primary-foreground/20"
                              >
                                <Plus className="size-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleQuickAdd(item)}
                              className="absolute bottom-2 right-2 rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground shadow-md transition-transform active:scale-95"
                            >
                              {item.customizationGroups?.length
                                ? "Customize"
                                : "Add"}
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedItem(item)}
                          className="mt-2.5 flex flex-1 flex-col justify-between px-1 pb-1 text-left"
                        >
                          <div className="flex items-start gap-1.5">
                            <span
                              className={cn(
                                "mt-1 flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border",
                                item.isVeg
                                  ? "border-emerald-600"
                                  : "border-red-600"
                              )}
                              aria-label={item.isVeg ? "Veg" : "Non-veg"}
                            >
                              <span
                                className={cn(
                                  "size-1.5 rounded-full",
                                  item.isVeg ? "bg-emerald-600" : "bg-red-600"
                                )}
                              />
                            </span>
                            <h3 className="line-clamp-2 text-xs font-semibold leading-snug sm:text-sm">
                              {item.name}
                            </h3>
                          </div>

                          <div className="mt-2 flex items-center justify-between">
                            <span className="text-xs font-bold text-foreground sm:text-sm">
                              {formatMoney(price, currency)}
                            </span>
                            {item.isFeatured ? (
                              <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                Popular
                              </span>
                            ) : null}
                          </div>
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}
      </div>

      {itemCount > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 p-3 backdrop-blur md:hidden">
          <Link href={buildPublicOrderPath(payload.tableToken, "cart")}>
            <Button className="w-full rounded-xl">
              View cart · {itemCount} · {formatMoney(summary.grandTotal, currency)}
            </Button>
          </Link>
        </div>
      ) : null}

      <aside className="fixed bottom-6 right-6 z-30 hidden w-72 rounded-2xl border border-border bg-card p-4 shadow-lg md:block">
        <p className="text-sm font-semibold">Your cart</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {itemCount === 0
            ? "Add items from the menu"
            : `${itemCount} item(s) · ${formatMoney(summary.grandTotal, currency)}`}
        </p>
        <div className="mt-3 flex gap-2">
          <Link
            href={buildPublicOrderPath(payload.tableToken, "cart")}
            className="flex-1"
          >
            <Button variant="outline" className="w-full rounded-xl" size="sm">
              Cart
            </Button>
          </Link>
          <Link
            href={buildPublicOrderPath(payload.tableToken, "checkout")}
            className="flex-1"
          >
            <Button className="w-full rounded-xl" size="sm" disabled={itemCount === 0}>
              Checkout
            </Button>
          </Link>
        </div>
      </aside>

      <OrderItemSheet
        item={selectedItem}
        currency={currency}
        open={Boolean(selectedItem)}
        onOpenChange={(open) => {
          if (!open) setSelectedItem(null);
        }}
        onAdd={(payloadItem) => {
          addItem(payloadItem);
          toast.success("Added to cart", payloadItem.name);
          setSelectedItem(null);
        }}
      />
    </PublicOrderShell>
  );
}
