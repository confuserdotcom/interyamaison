/** Stands in for next/cache outside Next: every read goes to the database, nothing is kept (CON-336). */
export const unstable_cache = <A extends unknown[], R>(f: (...a: A) => Promise<R>) => f;
export const revalidateTag = () => {};
export const revalidatePath = () => {};
export const updateTag = () => {};
