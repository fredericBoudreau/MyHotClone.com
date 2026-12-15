import { createFileRoute, Navigate } from "@tanstack/react-router";
import { SignInCard } from "@/components/messenger/account";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export const Route = createFileRoute("/login")({ component: Login });

function Login() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) {
    return <main className="grid min-h-dvh place-items-center bg-canvas" />;
  }
  if (user) return <Navigate to="/" />;
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas p-4">
      <SignInCard />
    </main>
  );
}
