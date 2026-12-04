import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
  HttpException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Observable, tap } from 'rxjs';
import type { Request, Response } from 'express';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');
  private readonly slowThresholdMs: number;

  constructor(@Optional() private readonly configService?: ConfigService) {
    const rawThreshold =
      this.configService?.get<string>('SLOW_REQUEST_THRESHOLD_MS') ??
      process.env.SLOW_REQUEST_THRESHOLD_MS;
    const parsed = Number(rawThreshold);
    this.slowThresholdMs = Number.isFinite(parsed) && parsed > 0 ? parsed : 500;
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const httpContext = context.switchToHttp();
    const req = httpContext.getRequest<Request>();
    const res = httpContext.getResponse<Response>();

    const method = req.method;
    const rawUrl = req.originalUrl || req.url || '/';
    const url = rawUrl.split('?')[0];
    const start = performance.now();

    const logCompletion = (statusCode: number) => {
      const durationMs = performance.now() - start;
      const formattedDuration = durationMs.toFixed(2);
      const message = `${method} ${url} ${statusCode} - ${formattedDuration} ms`;

      if (durationMs > this.slowThresholdMs) {
        this.logger.warn(`[SLOW REQUEST > ${this.slowThresholdMs}ms] ${message}`);
      } else {
        this.logger.log(message);
      }
    };

    return next.handle().pipe(
      tap({
        next: () => {
          logCompletion(res.statusCode || 200);
        },
        error: (error: any) => {
          const statusCode =
            error instanceof HttpException
              ? error.getStatus()
              : (error?.statusCode ?? error?.status ?? 500);
          logCompletion(statusCode);
        },
      }),
    );
  }
}
