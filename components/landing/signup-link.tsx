"use client";

import { signupHref } from "@/lib/referral";

/**
 * Signup button that keeps a referral code from the landing URL (/?ref=abc123) without making the
 * landing page dynamic: the href is resolved from the address bar at tap time.
 */
export function SignupLink({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <a
      href="/login"
      className={className}
      onClick={(e) => {
        const href = signupHref(window.location.search);
        if (href !== "/login") {
          e.preventDefault();
          window.location.assign(href);
        }
      }}
    >
      {children}
    </a>
  );
}
