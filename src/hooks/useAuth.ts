import { useCallback, useEffect, useMemo } from "react";
import { useNavigate } from "react-router";
import { trpc } from "@/providers/trpc";

export function useAuth({ redirectOnUnauthenticated = false, redirectPath = "/login" } = {}) {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const { data, isLoading, error, refetch } = trpc.auth.me.useQuery(void 0, { staleTime: 1000 * 60 * 5, retry: false });
  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: async () => {
      await utils.invalidate();
      navigate(redirectPath);
    },
  });
  const logout = useCallback(() => logoutMutation.mutate(), [logoutMutation]);
  useEffect(() => {
    if (redirectOnUnauthenticated && !isLoading && !data && window.location.pathname !== redirectPath) navigate(redirectPath);
  }, [redirectOnUnauthenticated, isLoading, data, navigate, redirectPath]);
  return useMemo(() => ({
    user: data ?? null,
    isAuthenticated: Boolean(data),
    isLoading: isLoading || logoutMutation.isPending,
    error,
    logout,
    refresh: refetch,
  }), [data, isLoading, logoutMutation.isPending, error, logout, refetch]);
}
