import type { BoardDocument } from "@stackframe/shared";

/**
 * The example board shown on the landing page. It is a static document
 * rendered by the real canvas components and is not stored anywhere.
 */
export const DEMO_BOARD: BoardDocument = {
  version: 1,
  nodes: [
    {
      id: "storefront",
      type: "client",
      position: { x: 0, y: 136 },
      data: { name: "Storefront", platform: "Next.js web", responsibilities: ["Cart and checkout", "Order history"] },
    },
    {
      id: "post-orders",
      type: "api",
      position: { x: 296, y: 152 },
      data: { method: "POST", path: "/v1/orders", request: "{ cartId, paymentMethodId }", response: "201 { orderId, status }" },
    },
    {
      id: "orders",
      type: "service",
      position: { x: 600, y: 120 },
      data: {
        name: "Orders",
        description: "Owns the order lifecycle from checkout to fulfilment.",
        technology: "NestJS",
        owner: "Checkout team",
        responsibilities: ["Validate carts", "Take payment", "Emit order events"],
      },
    },
    {
      id: "orders-db",
      type: "database",
      position: { x: 952, y: 0 },
      data: { name: "orders", engine: "PostgreSQL 17", tables: ["orders", "order_items", "payments"], relationships: "" },
    },
    {
      id: "order-events",
      type: "queue",
      position: { x: 952, y: 272 },
      data: { name: "order.placed", broker: "Redis Streams", producer: "Orders", consumer: "Notifications" },
    },
    {
      id: "notifications",
      type: "service",
      position: { x: 1272, y: 256 },
      data: { name: "Notifications", description: "", technology: "Node worker", owner: "Platform", responsibilities: ["Receipts", "Shipping updates"] },
    },
    {
      id: "stripe",
      type: "external",
      position: { x: 608, y: 408 },
      data: { provider: "Stripe", purpose: "Card payments and refunds", notes: "" },
    },
    {
      id: "why-queue",
      type: "decision",
      position: { x: 1272, y: -8 },
      data: {
        title: "Send receipts from a queue",
        context: "Email outages blocked checkout twice last quarter.",
        alternatives: ["Call the email API inline", "Queue the event"],
        chosen: "Queue the event",
        reasoning: "Checkout no longer waits on email.",
      },
    },
  ],
  edges: [
    { id: "e1", sourceHandle: "r", targetHandle: "l", source: "storefront", target: "post-orders", type: "relation", data: { relation: "calls", label: "" } },
    { id: "e2", sourceHandle: "r", targetHandle: "l", source: "post-orders", target: "orders", type: "relation", data: { relation: "calls", label: "" } },
    { id: "e3", sourceHandle: "r", targetHandle: "l", source: "orders", target: "orders-db", type: "relation", data: { relation: "writes", label: "" } },
    { id: "e4", sourceHandle: "r", targetHandle: "l", source: "orders", target: "order-events", type: "relation", data: { relation: "publishes", label: "" } },
    { id: "e5", sourceHandle: "l", targetHandle: "r", source: "notifications", target: "order-events", type: "relation", data: { relation: "consumes", label: "" } },
    { id: "e6", sourceHandle: "b", targetHandle: "t", source: "orders", target: "stripe", type: "relation", data: { relation: "depends", label: "charges" } },
  ],
};
