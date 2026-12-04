import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import cookieParser from 'cookie-parser';
import { Logger, ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const totalStart = performance.now();

  const nestInitStart = performance.now();
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const nestInitMs = (performance.now() - nestInitStart).toFixed(2);
  logger.log(`[STARTUP] NestJS initialization: ${nestInitMs} ms`);

  // Enable NestJS graceful shutdown hooks (SIGINT, SIGTERM) for PM2 and production hosts
  app.enableShutdownHooks();

  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Enable trust proxy when running behind reverse proxy (e.g. Nginx, Cloudflare, load balancers)
  if (process.env.NODE_ENV === 'production' || process.env.TRUST_PROXY === 'true') {
    const expressApp = app.getHttpAdapter().getInstance();
    expressApp.set('trust proxy', 1);
  }

  const configuredOrigins = process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL.split(',').map((url) => url.trim().replace(/\/+$/, ''))
    : [];

  const defaultOrigins = [
    'http://localhost:3000',
    'http://localhost:3001',
  ];

  const allowedOrigins = [...new Set([...defaultOrigins, ...configuredOrigins])];

  app.enableCors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. mobile apps, curl, server-to-server)
      if (!origin) {
        return callback(null, true);
      }

      if (allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
        return callback(null, true);
      }

      // Deny CORS gracefully without throwing an unhandled server exception
      callback(null, false);
    },
    credentials: true,
  });

  const listenStart = performance.now();
  const port = process.env.PORT ?? 3001;
  await app.listen(port);
  const listenMs = (performance.now() - listenStart).toFixed(2);
  const totalMs = (performance.now() - totalStart).toFixed(2);

  logger.log(`[STARTUP] Application listening: ${listenMs} ms (port ${port})`);
  logger.log(`[STARTUP] Total startup time: ${totalMs} ms`);
}
bootstrap();

