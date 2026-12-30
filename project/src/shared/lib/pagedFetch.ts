import { supabase } from './supabase';

const PAGE_SIZE = 1000;
const PAGE_CONCURRENCY = 4;

type OrderSpec = { column: string; ascending?: boolean; nullsFirst?: boolean };

/**
 * Fetches every row of a table via range() pagination. PostgREST caps each
 * response (~1000 rows), so single .limit(10000) queries silently truncate.
 * Pages are fetched in small concurrent batches to stay under browser
 * connection limits.
 */
/** Subset of PostgREST filter builder methods supported by `applyFilters`. */
export interface PagedFilterQuery {
  eq(column: string, value: unknown): PagedFilterQuery;
  neq(column: string, value: unknown): PagedFilterQuery;
  gt(column: string, value: unknown): PagedFilterQuery;
  gte(column: string, value: unknown): PagedFilterQuery;
  lt(column: string, value: unknown): PagedFilterQuery;
  lte(column: string, value: unknown): PagedFilterQuery;
  like(column: string, pattern: string): PagedFilterQuery;
  ilike(column: string, pattern: string): PagedFilterQuery;
  in(column: string, values: readonly unknown[]): PagedFilterQuery;
  is(column: string, value: boolean | null): PagedFilterQuery;
  or(filters: string): PagedFilterQuery;
  not(column: string, operator: string, value: unknown): PagedFilterQuery;
  match(query: Record<string, unknown>): PagedFilterQuery;
  filter(column: string, operator: string, value: unknown): PagedFilterQuery;
}

export async function fetchAllRows<T = Record<string, unknown>>({
  table,
  columns = '*',
  order,
  applyFilters,
  map,
}: {
  table: string;
  columns?: string;
  order?: OrderSpec[];
  applyFilters?: (query: PagedFilterQuery) => PagedFilterQuery;
  map?: (row: Record<string, unknown>) => T;
}): Promise<{ data: T[]; error: { message?: string } | null }> {
  try {
    let countQuery = supabase.from(table as never).select('id', { count: 'exact', head: true });
    if (applyFilters) countQuery = applyFilters(countQuery as unknown as PagedFilterQuery) as unknown as typeof countQuery;
    const { count, error: countError } = await countQuery;
    if (countError) return { data: [], error: countError };

    const total = count ?? 0;
    if (total === 0) return { data: [], error: null };

    const pageCount = Math.ceil(total / PAGE_SIZE);
    const rows: T[] = [];
    for (let start = 0; start < pageCount; start += PAGE_CONCURRENCY) {
      const batchSize = Math.min(PAGE_CONCURRENCY, pageCount - start);
      const pages = await Promise.all(
        Array.from({ length: batchSize }, (_, j) => {
          const page = start + j;
          let query = supabase.from(table as never).select(columns);
          if (applyFilters) query = applyFilters(query as unknown as PagedFilterQuery) as unknown as typeof query;
          for (const o of order ?? []) {
            query = query.order(o.column, { ascending: o.ascending ?? true, nullsFirst: o.nullsFirst });
          }
          return query.range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
        })
      );
      for (const { data, error } of pages) {
        if (error) return { data: [], error };
        const pageRows = (data ?? []) as unknown as Record<string, unknown>[];
        rows.push(...(map ? pageRows.map(map) : (pageRows as unknown as T[])));
      }
    }
    return { data: rows, error: null };
  } catch (error) {
    return { data: [], error: error as { message?: string } };
  }
}
