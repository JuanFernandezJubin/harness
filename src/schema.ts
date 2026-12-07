import fs from "node:fs";
import path from "node:path";
import { Ajv2020, type ErrorObject, type ValidateFunction } from "ajv/dist/2020.js";
import { schemasDir } from "./paths.js";

const ajv = new Ajv2020({
  allErrors: true,
  strict: false,
  validateFormats: false,
});

const cache = new Map<string, ValidateFunction>();

export function loadSchema(name: string): object {
  const file = path.join(schemasDir(), name);
  if (!fs.existsSync(file)) {
    throw new Error(`Schema not found: ${file}`);
  }
  return JSON.parse(fs.readFileSync(file, "utf8")) as object;
}

export function getValidator(name: string): ValidateFunction {
  const cached = cache.get(name);
  if (cached) return cached;
  const schema = loadSchema(name);
  const validate = ajv.compile(schema);
  cache.set(name, validate);
  return validate;
}

export function formatAjvErrors(errors: ErrorObject[] | null | undefined): string {
  if (!errors?.length) return "unknown validation error";
  return errors
    .map((e) => `${e.instancePath || "/"} ${e.message ?? ""}`.trim())
    .join("; ");
}

export function validateOrThrow(name: string, data: unknown): void {
  const validate = getValidator(name);
  if (validate(data)) return;
  throw new Error(`${name}: ${formatAjvErrors(validate.errors)}`);
}

export function validateQuiet(
  name: string,
  data: unknown,
): { ok: true } | { ok: false; error: string } {
  const validate = getValidator(name);
  if (validate(data)) return { ok: true };
  return { ok: false, error: formatAjvErrors(validate.errors) };
}
