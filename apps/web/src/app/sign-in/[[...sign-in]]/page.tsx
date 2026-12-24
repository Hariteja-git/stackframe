import type { Metadata } from "next";
import { SignIn } from "@clerk/nextjs";
import { Suspense } from "react";
import { AuthFrame, AuthNotConfigured } from "@/components/auth/auth-frame";
import { DevSignIn } from "@/components/auth/dev-sign-in";
import { AUTH_MODE } from "@/lib/env";
import { devAuthAvailable, serverEnv } from "@/lib/env.server";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  let content: React.ReactNode;
  if (AUTH_MODE === "dev") {
    content = devAuthAvailable() ? <DevSignIn mode="sign-in" /> : <AuthNotConfigured mode="dev" />;
  } else if (!serverEnv.clerkConfigured) {
    content = <AuthNotConfigured />;
  } else {
    content = <SignIn path="/sign-in" signUpUrl="/sign-up" signInUrl="/sign-in" fallbackRedirectUrl="/app" />;
  }
  return (
    <AuthFrame>
      <Suspense fallback={null}>{content}</Suspense>
    </AuthFrame>
  );
}
