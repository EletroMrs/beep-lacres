import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/orders/$id/driver")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/orders/$id/gate", params: { id: params.id }, replace: true });
  },
});
