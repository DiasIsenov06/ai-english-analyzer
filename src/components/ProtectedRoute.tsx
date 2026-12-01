"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export default function ProtectedRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const redirectAdmin = user?.role === 'admin' && pathname !== '/admin' && !pathname.startsWith('/admin/');

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/login");
    } else if (redirectAdmin) {
      router.replace('/admin');
    }
  }, [user, isLoading, redirectAdmin, router]);

  if (isLoading) {
    return (
      <div className="loading-panel" role="status"><div className="loader"/>Аккаунт жүктелуде…</div>
    );
  }

  if (!user || redirectAdmin) {
    return null;
  }

  return <>{children}</>;
}
