/** a value a field can take, with its label already in the page's language */
export type ViewOption = { value: string; label: string };
/** a field people filter or group by (Étape, Ville): its values are known, so they can be chips or columns */
export type ViewField = { key: string; label: string; options: readonly ViewOption[] };
/** a sort the page offers; the key is one of the page's `defineView` sorts */
export type ViewSortOption = { key: string; label: string };

import type { ViewQuery, ViewSpec } from "@/lib/admin/views/query";
/** what every view part needs to change the address: the page's spec, its current query, where it lives */
export type ViewNav = { spec: ViewSpec; query: ViewQuery; path: string; page: string };
