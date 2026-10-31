import { createFileRoute } from "@tanstack/react-router";
import { ApplySealsPage } from "@/components/ApplySealsPage";
export const Route = createFileRoute("/orders/$id/bottom")({
  head: () => ({ meta: [{ title: "Lacres inferiores" }] }),
  component: BottomPage,
});
function BottomPage() {
  return <ApplySealsPage id={Route.useParams().id} stage="inferior" />;
}
