/**
 * Claude Opus 5.6 and later can end a call with a normal 200 whose output does not match the
 * schema we sent, for a strict tool or a JSON answer (CON-414). What came back may be cut short:
 * never show it, parse it or run its tools. Sending the same request again can succeed.
 * Takes a plain string because the installed SDK does not name this stop reason yet.
 */
export const schemaFailed = (stop: string | null | undefined) => stop === "schema_enforcement_failed";
