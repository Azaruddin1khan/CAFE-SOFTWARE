"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Pencil,
  Power,
  QrCode,
  RefreshCw,
  Trash2,
} from "lucide-react";
import QRCode from "qrcode";
import { AppCard } from "@/components/cards/app-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { DsBadge } from "@/components/badges/ds-badge";
import { openConfirmDialog } from "@/components/feedback/confirm-presets";
import {
  deleteTable,
  generateTableQr,
  regenerateTableQr,
  revokeTableQr,
  updateTableStatus,
} from "@/actions/tables";
import {
  TABLE_SHAPE_LABELS,
  TABLE_STATUS_LABELS,
} from "@/config/tables";
import { formatRestaurantTableDate } from "@/lib/restaurant-tables";
import { useHasPermission } from "@/hooks/rbac";
import { toast } from "@/store/toast-store";
import { cn } from "@/lib/utils";
import type {
  RestaurantTable,
  RestaurantTableStatus,
} from "@/types/restaurant-table";

const statusVariant: Record<
  RestaurantTableStatus,
  "success" | "warning" | "info" | "secondary" | "danger"
> = {
  available: "success",
  reserved: "warning",
  occupied: "info",
  cleaning: "secondary",
  "out-of-service": "danger",
};

type RestaurantTableDetailsProps = {
  table: RestaurantTable;
};

export function RestaurantTableDetails({ table }: RestaurantTableDetailsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const canEdit = useHasPermission(["tables.edit", "tables.manage"]);
  const canDelete = useHasPermission(["tables.delete", "tables.manage"]);

  const rawQrPath =
    table.qr?.isActive && table.qr.publicUrl
      ? table.qr.publicUrl
      : table.qrCodePlaceholder?.startsWith("/") ||
          table.qrCodePlaceholder?.startsWith("http")
        ? table.qrCodePlaceholder
        : "";

  const [fullQrUrl, setFullQrUrl] = useState<string>(rawQrPath);

  useEffect(() => {
    if (!rawQrPath) {
      setFullQrUrl("");
      setQrDataUrl(null);
      return;
    }

    const resolvedUrl = rawQrPath.startsWith("http")
      ? rawQrPath
      : `${window.location.origin}${rawQrPath}`;
    setFullQrUrl(resolvedUrl);

    let cancelled = false;
    QRCode.toDataURL(resolvedUrl, {
      width: 240,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [rawQrPath]);

  function handleGenerateQr(isRegenerate = false) {
    startTransition(async () => {
      const action = isRegenerate ? regenerateTableQr : generateTableQr;
      const result = await action({ tableId: table.id });
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      toast.success(isRegenerate ? "QR regenerated" : "QR generated", table.tableName);
      router.refresh();
    });
  }

  function handleRevokeQr() {
    startTransition(async () => {
      const result = await revokeTableQr({ tableId: table.id });
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      toast.success("QR revoked", table.tableName);
      router.refresh();
    });
  }

  async function handleCopyUrl() {
    if (!fullQrUrl) return;
    try {
      await navigator.clipboard.writeText(fullQrUrl);
      setCopied(true);
      toast.success("QR link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Unable to copy link");
    }
  }

  function handleDownloadQr() {
    if (!qrDataUrl) return;
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = `${table.tableNumber.toLowerCase()}-qr.png`;
    link.click();
  }

  function handleDelete() {
    openConfirmDialog("delete", {
      title: `Delete “${table.tableName}”?`,
      description: "This table will be soft-deleted and removed from the list.",
      confirmLabel: "Delete",
      onConfirm: async () => {
        const result = await deleteTable({ id: table.id });
        if (!result.success) {
          toast.error(result.error.message);
          return;
        }
        toast.success("Table deleted", table.tableName);
        router.push("/tables");
        router.refresh();
      },
    });
  }

  function cycleStatus() {
    const order: RestaurantTableStatus[] = [
      "available",
      "reserved",
      "occupied",
      "cleaning",
      "out-of-service",
    ];
    const index = order.indexOf(table.status);
    const next = order[(index + 1) % order.length];
    startTransition(async () => {
      const result = await updateTableStatus({ id: table.id, status: next });
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      toast.success("Status updated", TABLE_STATUS_LABELS[result.data.status]);
      router.refresh();
    });
  }

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-4">
      <AppCard
        title={table.tableName}
        description={`Table ${table.tableNumber}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <DsBadge variant={statusVariant[table.status]} size="sm">
              {TABLE_STATUS_LABELS[table.status]}
            </DsBadge>
            <DsBadge
              variant={table.isActive ? "success" : "secondary"}
              size="sm"
            >
              {table.isActive ? "Active" : "Inactive"}
            </DsBadge>
            {canEdit.allowed ? (
              <Link
                href={`/tables/${table.id}/edit`}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "rounded-xl"
                )}
              >
                <Pencil className="size-3.5" />
                Edit
              </Link>
            ) : null}
          </div>
        }
      >
        <dl className="grid gap-4 sm:grid-cols-2">
          <DetailItem label="Table number" value={table.tableNumber} mono />
          <DetailItem label="Capacity" value={`${table.capacity} seats`} />
          <DetailItem label="Shape" value={TABLE_SHAPE_LABELS[table.shape]} />
          <DetailItem label="Floor" value={table.floorLabel ?? "—"} />
          <DetailItem label="Location" value={table.location || "—"} />
          <DetailItem
            label="Display order"
            value={String(table.displayOrder)}
          />
          <DetailItem
            label="Created"
            value={formatRestaurantTableDate(table.createdAt)}
          />
          <DetailItem
            label="Updated"
            value={formatRestaurantTableDate(table.updatedAt)}
          />
          {table.notes ? (
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted-foreground">Notes</dt>
              <dd className="mt-1 text-sm leading-relaxed">{table.notes}</dd>
            </div>
          ) : null}
        </dl>

        <div className="mt-6 rounded-xl border border-border bg-muted/20 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <QrCode className="size-4 text-primary" aria-hidden />
              Table QR Code
            </div>
            {canEdit.allowed ? (
              <div className="flex flex-wrap items-center gap-2">
                {rawQrPath ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="rounded-xl"
                      disabled={isPending}
                      onClick={() => handleGenerateQr(true)}
                    >
                      <RefreshCw className="size-3.5" />
                      Regenerate
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="rounded-xl text-destructive hover:text-destructive"
                      disabled={isPending}
                      onClick={handleRevokeQr}
                    >
                      Revoke
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-xl"
                    disabled={isPending}
                    onClick={() => handleGenerateQr(false)}
                  >
                    <QrCode className="size-3.5" />
                    Generate QR Code
                  </Button>
                )}
              </div>
            ) : null}
          </div>

          {rawQrPath ? (
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              {qrDataUrl ? (
                <div className="shrink-0 rounded-xl border border-border bg-white p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrDataUrl}
                    alt={`QR code for ${table.tableName}`}
                    className="size-36"
                  />
                </div>
              ) : (
                <div className="flex size-36 shrink-0 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
                  Loading QR...
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-xs text-muted-foreground">
                  Customers can scan this QR code to open the digital menu and place orders for{" "}
                  <span className="font-medium text-foreground">{table.tableName}</span>.
                </p>
                <p className="break-all rounded-lg bg-background px-2.5 py-1.5 font-mono text-xs text-muted-foreground">
                  {fullQrUrl}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-xl"
                    onClick={handleCopyUrl}
                  >
                    {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copied ? "Copied" : "Copy link"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-xl"
                    disabled={!qrDataUrl}
                    onClick={handleDownloadQr}
                  >
                    <Download className="size-3.5" />
                    Download PNG
                  </Button>
                  <a
                    href={rawQrPath}
                    target="_blank"
                    rel="noreferrer"
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      "rounded-xl"
                    )}
                  >
                    <ExternalLink className="size-3.5" />
                    Open order page
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No QR code generated yet. Click &ldquo;Generate QR Code&rdquo; to create a scannable table QR.
            </p>
          )}
        </div>

        <div className="mt-6 flex flex-wrap gap-2 border-t border-border/60 pt-4">
          <Link
            href="/tables"
            className={cn(buttonVariants({ variant: "outline" }), "rounded-xl")}
          >
            Back to list
          </Link>
          {canEdit.allowed ? (
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              disabled={isPending}
              onClick={cycleStatus}
            >
              <Power className="size-4" />
              Cycle status
            </Button>
          ) : null}
          {canDelete.allowed ? (
            <Button
              type="button"
              variant="destructive"
              className="rounded-xl"
              onClick={handleDelete}
            >
              <Trash2 className="size-4" />
              Delete
            </Button>
          ) : null}
        </div>
      </AppCard>
    </div>
  );
}

function DetailItem({
  label,
  value,
  mono,
  children,
}: {
  label: string;
  value: string;
  mono?: boolean;
  children?: ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "mt-1 text-sm font-medium",
          mono && "font-mono text-xs text-muted-foreground"
        )}
      >
        {children ?? value}
      </dd>
    </div>
  );
}
