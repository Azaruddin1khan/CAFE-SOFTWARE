"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, Menu, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/hooks/auth";
import { APP_ROLE_LABELS } from "@/lib/auth/roles";
import { useUiStore } from "@/store/ui-store";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { NotificationBell } from "@/components/notifications";
import { GlobalSearch } from "@/components/search";
import { ThemeToggle } from "@/components/theme";

const RESTAURANT_FALLBACK = "DineFlow";
const USER_PLACEHOLDER = {
  initials: "AD",
  name: "Alex Doe",
  role: "Manager",
};

type NavbarProps = {
  restaurantName?: string;
};

export function Navbar({ restaurantName }: NavbarProps) {
  const openMobileSidebar = useUiStore((state) => state.openMobileSidebar);
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const displayName = user?.name || USER_PLACEHOLDER.name;
  const displayRole =
    (user?.role && APP_ROLE_LABELS[user.role]) ||
    user?.role ||
    USER_PLACEHOLDER.role;
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || USER_PLACEHOLDER.initials;

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="flex h-16 items-center gap-3 px-4 md:px-6">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={openMobileSidebar}
          aria-label="Open navigation menu"
        >
          <Menu className="size-5" />
        </Button>

        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="hidden min-w-0 items-center gap-2 sm:flex">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
              <Store className="size-4" aria-hidden />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium leading-none">
                {restaurantName || RESTAURANT_FALLBACK}
              </p>
              <p className="truncate text-xs text-muted-foreground">Restaurant</p>
            </div>
          </div>

          <Separator orientation="vertical" className="hidden h-6 sm:block" />

          <div className="hidden min-w-0 flex-1 md:block">
            <BreadcrumbNav />
          </div>
        </div>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <GlobalSearch className="mr-1 hidden lg:flex" />
          <GlobalSearch compact className="lg:hidden" />

          <ThemeToggle />

          <NotificationBell />

          <Separator orientation="vertical" className="mx-1 hidden h-6 sm:block" />

          <div className="relative pl-1" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary text-xs font-semibold text-primary-foreground">
                {initials}
              </div>
              <div className="hidden min-w-0 max-w-[140px] sm:block">
                <p className="truncate text-sm font-medium leading-tight">
                  {displayName}
                </p>
                <p className="truncate text-xs text-muted-foreground leading-tight">
                  {displayRole}
                </p>
              </div>
              <ChevronDown
                className={`hidden size-3.5 shrink-0 text-muted-foreground transition-transform sm:block ${
                  menuOpen ? "rotate-180" : ""
                }`}
                aria-hidden
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-56 origin-top-right rounded-xl border border-border bg-card p-1.5 text-card-foreground shadow-lg z-50"
              >
                <div className="px-2.5 py-2">
                  <p className="truncate text-sm font-medium">{displayName}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {user?.email || displayRole}
                  </p>
                </div>
                <Separator className="my-1" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    void logout();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10"
                >
                  <LogOut className="size-4" aria-hidden />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-border px-4 py-2 md:hidden">
        <div className="mb-2 flex items-center gap-2 sm:hidden">
          <Store className="size-3.5 text-muted-foreground" aria-hidden />
          <span className="truncate text-xs font-medium">{restaurantName || RESTAURANT_FALLBACK}</span>
        </div>
        <BreadcrumbNav />
      </div>
    </header>
  );
}
