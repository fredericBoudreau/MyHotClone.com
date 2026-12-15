import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/u/$username")({
  validateSearch: (search: Record<string, unknown>) => ({
    id: typeof search.id === "string" ? search.id : "",
  }),
  beforeLoad: ({ params, search }) => {
    throw redirect({
      to: "/",
      search: { u: decodeURIComponent(params.username), id: search.id },
    });
  },
});

