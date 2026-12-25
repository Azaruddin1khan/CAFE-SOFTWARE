import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase, toObjectId } from "@/lib/database";
import { tableQrService } from "@/lib/table-qr";
import { CustomerModel } from "@/models/customer";
import {
  GUEST_SESSION_COOKIE,
  getGuestSessionFromCookie,
  normalizeGuestPhone,
  signGuestSession,
} from "@/lib/qr-ordering/guest-auth";

function hashOtp(otp: string, phone: string): string {
  return crypto
    .createHash("sha256")
    .update(`${phone}:${otp}`)
    .digest("hex");
}

export async function GET() {
  const session = await getGuestSessionFromCookie();
  if (!session) {
    return NextResponse.json({ authenticated: false, customer: null });
  }
  return NextResponse.json({
    authenticated: true,
    customer: {
      id: session.customerId,
      restaurantId: session.restaurantId,
      name: session.name,
      phone: session.phone,
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: string;
      tableToken?: string;
      name?: string;
      phone?: string;
      otp?: string;
    };

    const action = body.action;
    const tableToken = String(body.tableToken ?? "").trim();
    const name = String(body.name ?? "").trim();
    const phone = normalizeGuestPhone(String(body.phone ?? ""));

    if (!tableToken) {
      return NextResponse.json(
        { ok: false, error: "Invalid table token." },
        { status: 400 }
      );
    }

    const resolution = await tableQrService.resolvePublicToken(tableToken);
    if (resolution.state !== "valid" || !resolution.restaurantId) {
      return NextResponse.json(
        { ok: false, error: "This table QR is not active." },
        { status: 400 }
      );
    }

    if (phone.length < 10 || phone.length > 15) {
      return NextResponse.json(
        { ok: false, error: "Enter a valid 10-digit phone number." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const db = mongoose.connection.db;
    if (!db) {
      return NextResponse.json(
        { ok: false, error: "Database unavailable." },
        { status: 500 }
      );
    }

    const otpCollection = db.collection("qr_customer_otps");
    const restaurantId = resolution.restaurantId;

    if (action === "send_otp") {
      if (name.length < 2) {
        return NextResponse.json(
          { ok: false, error: "Enter your name (min 2 characters)." },
          { status: 400 }
        );
      }

      const otp = String(crypto.randomInt(100000, 999999));
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);

      await otpCollection.updateOne(
        { restaurantId, phone },
        {
          $set: {
            restaurantId,
            phone,
            name,
            otpHash: hashOtp(otp, phone),
            expiresAt,
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true }
      );

      // No external SMS gateway configured yet: return demoOtp so user can verify seamlessly
      const hasSmsProvider = Boolean(
        process.env.SMS_PROVIDER && process.env.SMS_API_KEY
      );

      return NextResponse.json({
        ok: true,
        message: hasSmsProvider
          ? "OTP sent to your phone."
          : `Verification OTP: ${otp}`,
        demoOtp: hasSmsProvider ? undefined : otp,
      });
    }

    if (action === "verify_otp") {
      const otp = String(body.otp ?? "").trim();
      if (!/^\d{6}$/.test(otp)) {
        return NextResponse.json(
          { ok: false, error: "Enter the 6-digit OTP." },
          { status: 400 }
        );
      }

      const record = await otpCollection.findOne({ restaurantId, phone });
      if (!record || new Date(record.expiresAt) < new Date()) {
        return NextResponse.json(
          { ok: false, error: "OTP expired. Please request a new OTP." },
          { status: 400 }
        );
      }

      if (record.otpHash !== hashOtp(otp, phone)) {
        return NextResponse.json(
          { ok: false, error: "Incorrect OTP. Please try again." },
          { status: 400 }
        );
      }

      await otpCollection.deleteOne({ _id: record._id });

      const finalName = name || String(record.name ?? "Guest");
      const restObjectId = toObjectId(restaurantId);

      let customer = await CustomerModel.findOne({
        restaurantId: restObjectId,
        phone,
        isDeleted: { $ne: true },
      }).exec();

      if (!customer) {
        customer = await CustomerModel.create({
          restaurantId: restObjectId,
          branchId: resolution.branchId ? toObjectId(resolution.branchId) : null,
          fullName: finalName,
          phone,
          status: "active",
        });
      } else if (finalName && customer.fullName !== finalName) {
        customer.fullName = finalName;
        await customer.save();
      }

      const sessionPayload = {
        customerId: String(customer._id),
        restaurantId,
        name: customer.fullName,
        phone: customer.phone,
      };
      const signedToken = signGuestSession(sessionPayload);

      const response = NextResponse.json({
        ok: true,
        customer: sessionPayload,
      });

      response.cookies.set(GUEST_SESSION_COOKIE, signedToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });

      return response;
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported action." },
      { status: 400 }
    );
  } catch (error) {
    console.error("Guest OTP auth error:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to process login request." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(GUEST_SESSION_COOKIE);
  return response;
}
