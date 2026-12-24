import "reflect-metadata";
import { type INestApplication, Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import helmet from "helmet";
import { AppModule } from "./app.module.js";
import { ApiExceptionFilter } from "./common/errors.js";
import type { Env } from "./config/env.js";

export async function createApp(env: Env): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.register(env), {
    logger: env.NODE_ENV === "test" ? ["error"] : ["log", "warn", "error"],
    bodyParser: false,
  });
  app.useBodyParser("json", { limit: "2mb" });
  app.use(helmet());
  app.enableCors({
    origin: env.webOrigins,
    credentials: false,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Authorization", "Content-Type"],
    maxAge: 600,
  });
  app.set("trust proxy", 1);
  app.useGlobalFilters(new ApiExceptionFilter());
  // Serverless platforms stop instances themselves; shutdown hooks are for long-running servers.
  if (!process.env.VERCEL) app.enableShutdownHooks();
  if (env.AUTH_MODE === "dev") {
    new Logger("Auth").warn("AUTH_MODE=dev — using the development sign-in double. Never use this in production.");
  }
  return app;
}
