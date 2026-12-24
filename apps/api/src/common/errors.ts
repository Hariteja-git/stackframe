import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Response } from "express";
import type { ApiError } from "@stackframe/shared";

/** Domain error carrying a stable machine-readable code. */
export class AppError extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message, status);
  }
}

export const errors = {
  unauthorized: (message = "Sign in to continue.") => new AppError(HttpStatus.UNAUTHORIZED, "unauthorized", message),
  forbidden: (message = "You don't have permission to do that.") => new AppError(HttpStatus.FORBIDDEN, "forbidden", message),
  /** Used for resources the caller may not know exist, so private resources are indistinguishable from missing ones. */
  notFound: (what = "Resource") => new AppError(HttpStatus.NOT_FOUND, "not_found", `${what} not found.`),
  conflict: (message: string) => new AppError(HttpStatus.CONFLICT, "conflict", message),
  badRequest: (message: string, details?: unknown) => new AppError(HttpStatus.BAD_REQUEST, "bad_request", message, details),
  validation: (details: unknown) =>
    new AppError(HttpStatus.UNPROCESSABLE_ENTITY, "validation_failed", "Some fields need attention.", details),
  gone: (message: string) => new AppError(HttpStatus.GONE, "gone", message),
};

const STATUS_CODES: Record<number, string> = {
  400: "bad_request",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  405: "method_not_allowed",
  409: "conflict",
  413: "payload_too_large",
  422: "validation_failed",
  429: "rate_limited",
};

interface PrismaLikeError {
  code?: string;
  name?: string;
}

/** Converts every thrown error into the `{ error: { code, message } }` response shape. */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger("ApiExceptionFilter");

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const { status, body } = this.toResponse(exception);
    if (status >= 500) this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    res.status(status).json(body);
  }

  private toResponse(exception: unknown): { status: number; body: ApiError } {
    if (exception instanceof AppError) {
      return {
        status: exception.getStatus(),
        body: { error: { code: exception.code, message: exception.message, details: exception.details } },
      };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const message =
        status === 429 ? "Too many requests. Wait a moment and try again." : exception.message || "Request failed.";
      return { status, body: { error: { code: STATUS_CODES[status] ?? "http_error", message } } };
    }
    const prismaError = exception as PrismaLikeError;
    if (prismaError?.code === "P2002") {
      return { status: 409, body: { error: { code: "conflict", message: "That already exists." } } };
    }
    if (prismaError?.code === "P2025") {
      return { status: 404, body: { error: { code: "not_found", message: "Resource not found." } } };
    }
    if ((exception as { type?: string })?.type === "entity.too.large") {
      return { status: 413, body: { error: { code: "payload_too_large", message: "The request is too large." } } };
    }
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: { error: { code: "internal_error", message: "Something went wrong on our side. Try again." } },
    };
  }
}
