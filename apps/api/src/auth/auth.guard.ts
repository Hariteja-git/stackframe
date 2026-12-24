import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import type { UserProfile } from "@stackframe/database";
import { errors } from "../common/errors.js";
import { IdentityService } from "./identity.service.js";

const IS_PUBLIC = "stackframe:isPublic";
/** Marks a route as reachable without a session. Everything else requires one. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export interface AuthedRequest extends Request {
  user?: UserProfile;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly identity: IdentityService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()]);
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7).trim() : null;

    if (!token) {
      if (isPublic) return true;
      throw errors.unauthorized();
    }
    const identity = await this.identity.verify(token);
    if (!identity) {
      if (isPublic) return true;
      throw errors.unauthorized("Your session has expired. Sign in again.");
    }
    req.user = await this.identity.resolveProfile(identity);
    return true;
  }
}

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): UserProfile => {
  const req = ctx.switchToHttp().getRequest<AuthedRequest>();
  if (!req.user) throw errors.unauthorized();
  return req.user;
});
