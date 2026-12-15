import { createFileRoute } from "@tanstack/react-router";
import { Kupidz } from "@/components/messenger/kupidz";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>) => ({
    u: typeof search.u === "string" ? search.u : "",
    id: typeof search.id === "string" ? search.id : "",
  }),
  component: Home,
});

function Home() {
  const { u, id } = Route.useSearch();
  return <Kupidz profileUsername={u || undefined} profileId={id || undefined} />;
}

