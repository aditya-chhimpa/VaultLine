import { parse } from "yaml";
import { readFileSync } from "node:fs";
import type { Rule, TenantConfig } from "./types";

export const loadRules = (path: string | URL): Rule[] =>
  parse(readFileSync(path, "utf8")).rules;

export const loadTenant = (path: string | URL): TenantConfig =>
  parse(readFileSync(path, "utf8"));