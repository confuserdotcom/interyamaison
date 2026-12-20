import { saveProduct } from "./catalogue/saveProduct";
import { setProductOnline } from "./catalogue/setProductOnline";
import type { AnyCommand } from "./types";

/**
 * Every command, once. The assistant's tool list and the MCP server are made from this list, never
 * written by hand next to it; registry.test.ts checks each entry.
 */
export const COMMANDS: readonly AnyCommand[] = [saveProduct, setProductOnline];

export const commandNamed = (name: string): AnyCommand | undefined => COMMANDS.find((c) => c.name === name);
