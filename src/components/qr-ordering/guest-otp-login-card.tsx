"use client";

import { useState } from "react";
import { CheckCircle2, KeyRound, Loader2, Phone, ShieldCheck, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/store/toast-store";

export type GuestCustomerSession = {
  id: string;
  restaurantId: string;
  name: string;
  phone: string;
};

type GuestOtpLoginCardProps = {
  tableToken: string;
  title?: string;
  subtitle?: string;
  onSuccess: (customer: GuestCustomerSession) => void;
};

export function GuestOtpLoginCard({
  tableToken,
  title = "Quick Login with OTP",
  subtitle = "Enter your name and phone number once — you stay logged in for future orders.",
  onSuccess,
}: GuestOtpLoginCardProps) {
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error("Please enter your name");
      return;
    }
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10) {
      toast.error("Please enter a valid 10-digit phone number");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/public/order/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_otp",
          tableToken,
          name: name.trim(),
          phone: digits,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error || "Unable to send OTP");
        return;
      }
      if (data.demoOtp) {
        setDemoOtpHint(data.demoOtp);
        setOtp(data.demoOtp);
      }
      setStep("otp");
      toast.success("OTP sent", data.demoOtp ? `Demo OTP: ${data.demoOtp}` : undefined);
    } catch {
      toast.error("Network error while sending OTP");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      toast.error("Enter the 6-digit OTP");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/public/order/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_otp",
          tableToken,
          name: name.trim(),
          phone: phone.replace(/\D/g, ""),
          otp: otp.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.customer) {
        toast.error(data.error || "Invalid OTP");
        return;
      }
      toast.success(`Welcome, ${data.customer.name}!`);
      onSuccess(data.customer);
    } catch {
      toast.error("Network error while verifying OTP");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <ShieldCheck className="size-5" aria-hidden />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight">{title}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>

      {step === "phone" ? (
        <form onSubmit={handleSendOtp} className="mt-4 space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">
              Your Name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rahul Sharma"
                className="h-10 rounded-xl pl-9"
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">
              Phone Number
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="tel"
                inputMode="numeric"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="h-10 rounded-xl pl-9"
                required
              />
            </div>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="h-10 w-full rounded-xl font-medium"
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Sending OTP...
              </>
            ) : (
              "Send OTP"
            )}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3">
          {demoOtpHint ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>
                Your verification OTP is{" "}
                <strong className="font-mono tracking-wider">{demoOtpHint}</strong>
              </span>
            </div>
          ) : null}

          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">
              Enter 6-digit OTP sent to {phone}
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="6-digit OTP"
                className="h-10 rounded-xl pl-9 font-mono tracking-widest"
                required
              />
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={() => {
                setStep("phone");
                setOtp("");
                setDemoOtpHint(null);
              }}
              className="h-10 rounded-xl"
            >
              Change number
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="h-10 flex-1 rounded-xl font-medium"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                "Verify & Continue"
              )}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
