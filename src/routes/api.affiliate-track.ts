import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const payloadSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("click"),
    ref: z.string().trim().min(3).max(24),
    productId: z.string().trim().max(40).optional(),
    path: z.string().trim().max(200),
  }),
  z.object({
    kind: z.literal("order"),
    ref: z.string().trim().min(3).max(24),
    items: z
      .array(
        z.object({
          productId: z.string().trim().min(1).max(40),
          qty: z.number().int().min(1).max(99),
        }),
      )
      .min(1)
      .max(30),
    customerName: z.string().trim().max(80).default("Customer"),
    customerAddress: z.string().trim().max(300).optional().default(""),
    source: z.enum(["cart", "whatsapp", "direct"]).default("cart"),
  }),
]);

export const Route = createFileRoute("/api/affiliate-track")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const raw = await request.json();
          const data = payloadSchema.parse(raw);
          const s = await import("@/lib/affiliate.server");
          if (data.kind === "click") {
            const res = await s.recordClick({
              ref: data.ref,
              productId: data.productId,
              path: data.path,
            });
            return Response.json(res);
          }
          const res = await s.createReferredOrder({
            ref: data.ref,
            items: data.items,
            customerName: data.customerName,
            customerAddress: data.customerAddress,
            source: data.source,
          });
          return Response.json({ recorded: true, orderId: res.order.id });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Invalid tracking request.";
          return Response.json({ recorded: false, error: msg }, { status: 400 });
        }
      },
    },
  },
});
