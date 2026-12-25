import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase, notDeletedFilter, toObjectId } from "@/lib/database";
import { tableQrService } from "@/lib/table-qr";
import { getGuestSessionFromCookie } from "@/lib/qr-ordering/guest-auth";
import { OrderModel } from "@/models/order";
import { PublicOrderPlaceholderModel } from "@/models/qr-ordering";

export async function GET(req: NextRequest) {
  try {
    const session = await getGuestSessionFromCookie();
    if (!session) {
      return NextResponse.json(
        { authenticated: false, orders: [] },
        { status: 200 }
      );
    }

    const tableToken = req.nextUrl.searchParams.get("tableToken")?.trim() ?? "";
    let restaurantId = session.restaurantId;

    if (tableToken) {
      const resolution = await tableQrService.resolvePublicToken(tableToken);
      if (resolution.state === "valid" && resolution.restaurantId) {
        restaurantId = resolution.restaurantId;
      }
    }

    await connectToDatabase();
    const restObjectId = toObjectId(restaurantId);

    // Find tracking placeholders for this customer phone in this restaurant
    const placeholders = await PublicOrderPlaceholderModel.find(
      notDeletedFilter({
        restaurantId: restObjectId,
        guestPhone: session.phone,
      })
    )
      .sort({ createdAt: -1 })
      .limit(30)
      .lean()
      .exec();

    const orderIdsFromPlaceholders = placeholders
      .map((p) => p.orderId)
      .filter((id): id is NonNullable<typeof id> => Boolean(id));

    const filter: Record<string, unknown> = notDeletedFilter({
      restaurantId: restObjectId,
      $or: [
        ...(orderIdsFromPlaceholders.length > 0
          ? [{ _id: { $in: orderIdsFromPlaceholders } }]
          : []),
        { customerId: toObjectId(session.customerId) },
        { notes: { $regex: session.phone } },
      ],
    });

    const orders = await OrderModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(30)
      .select("orderNumber status paymentStatus items grandTotal createdAt")
      .lean()
      .exec();

    const trackingByOrderId = new Map(
      placeholders.map((p) => [String(p.orderId), p.trackingToken])
    );

    const result = orders.map((order) => ({
      id: String(order._id),
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.paymentStatus,
      grandTotal: order.grandTotal ?? 0,
      items: (order.items ?? []).map((i) => ({
        name: i.name,
        quantity: i.quantity,
        price: i.price,
      })),
      trackingToken: trackingByOrderId.get(String(order._id)) ?? null,
      createdAt:
        order.createdAt instanceof Date
          ? order.createdAt.toISOString()
          : String(order.createdAt),
    }));

    return NextResponse.json({
      authenticated: true,
      customer: {
        name: session.name,
        phone: session.phone,
      },
      orders: result,
    });
  } catch (error) {
    console.error("Guest order history error:", error);
    return NextResponse.json(
      { authenticated: false, orders: [], error: "Unable to load orders." },
      { status: 500 }
    );
  }
}
