import { type PipeTransform } from "@nestjs/common";
import type { ZodType } from "zod";
import { errors } from "./errors.js";

/**
 * Validates a request body (or param) against a shared zod schema. The same
 * schemas power client-side form validation in the web app.
 */
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw errors.validation(
        result.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
      );
    }
    return result.data;
  }
}

export const zod = <T>(schema: ZodType<T>) => new ZodPipe(schema);
