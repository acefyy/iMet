import "server-only";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { requireAccountConfig } from "../config";

function createDatabase() {
  const { databaseUrl } = requireAccountConfig();
  return drizzle(postgres(databaseUrl, { max: 5, prepare: false, idle_timeout: 20, connect_timeout: 10 }), { schema });
}
let database: ReturnType<typeof createDatabase> | undefined;
export function getDb() { return database ??= createDatabase(); }
export type Database = ReturnType<typeof getDb>;
