import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  listCategoriesApi,
  listCupTypesApi,
  listMenuItemsApi,
  listUsersApi,
} from "@/lib/api";
import type { CategoryOut, CupTypeOut, MenuItemOut, UserOut } from "@/types/api";

export const lookupKeys = {
  menuItems: ["menu", "items"] as const,
  categories: ["menu", "categories"] as const,
  cupTypes: ["cups", "types"] as const,
  users: ["users"] as const,
};

export function useMenuItemsMap() {
  const query = useQuery({
    queryKey: lookupKeys.menuItems,
    queryFn: () => listMenuItemsApi(),
    staleTime: 5 * 60 * 1000,
  });

  const map = useMemo(() => {
    const m = new Map<number, MenuItemOut>();
    for (const item of query.data ?? []) {
      m.set(item.id, item);
    }
    return m;
  }, [query.data]);

  return { ...query, map };
}

export function useCategoriesMap() {
  const query = useQuery({
    queryKey: lookupKeys.categories,
    queryFn: listCategoriesApi,
    staleTime: 5 * 60 * 1000,
  });

  const map = useMemo(() => {
    const m = new Map<number, CategoryOut>();
    for (const cat of query.data ?? []) {
      m.set(cat.id, cat);
    }
    return m;
  }, [query.data]);

  return { ...query, map };
}

export function useCupTypesMap() {
  const query = useQuery({
    queryKey: lookupKeys.cupTypes,
    queryFn: listCupTypesApi,
    staleTime: 5 * 60 * 1000,
  });

  const map = useMemo(() => {
    const m = new Map<number, CupTypeOut>();
    for (const ct of query.data ?? []) {
      m.set(ct.id, ct);
    }
    return m;
  }, [query.data]);

  return { ...query, map };
}

export function useUsersMap(enabled = true) {
  const query = useQuery({
    queryKey: lookupKeys.users,
    queryFn: listUsersApi,
    enabled,
    staleTime: 5 * 60 * 1000,
  });

  const map = useMemo(() => {
    const m = new Map<number, UserOut>();
    for (const u of query.data ?? []) {
      m.set(u.id, u);
    }
    return m;
  }, [query.data]);

  return { ...query, map };
}
