import { createFileRoute } from "@tanstack/react-router";
import { ApplySealsPage } from "@/components/ApplySealsPage";
export const Route = createFileRoute("/orders/$id/top")({
  head: () => ({ meta: [{ title: "Lacres superiores" }] }),
  component: TopPage,
});
function TopPage() {
  return <ApplySealsPage id={Route.useParams().id} stage="superior" />;
}
