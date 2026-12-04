import { ExecutionContext, CallHandler, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { of, throwError, lastValueFrom } from 'rxjs';
import { LoggingInterceptor } from './logging.interceptor';

describe('LoggingInterceptor', () => {
  const createHttpContext = (method = 'GET', url = '/health', statusCode = 200): ExecutionContext =>
    ({
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => ({ method, originalUrl: url, url }),
        getResponse: () => ({ statusCode }),
      }),
    }) as unknown as ExecutionContext;

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('logs normal requests with method, path, status code, and duration', async () => {
    const interceptor = new LoggingInterceptor({
      get: jest.fn(() => '500'),
    } as any);
    const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

    const next: CallHandler = { handle: () => of({ ok: true }) };
    const result = await lastValueFrom(interceptor.intercept(createHttpContext('GET', '/health?token=secret', 200), next));

    expect(result).toEqual({ ok: true });
    expect(logSpy).toHaveBeenCalledWith(expect.stringMatching(/^GET \/health 200 - \d+\.\d{2} ms$/));
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('logs a warning when request duration exceeds threshold', async () => {
    const interceptor = new LoggingInterceptor({
      get: jest.fn(() => '10'),
    } as any);
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

    const perfNow = jest.spyOn(performance, 'now');
    perfNow.mockReturnValueOnce(1000).mockReturnValueOnce(1050);

    const next: CallHandler = { handle: () => of({ ok: true }) };
    await lastValueFrom(interceptor.intercept(createHttpContext('POST', '/payments/create-order', 201), next));

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('[SLOW REQUEST > 10ms] POST /payments/create-order 201 - 50.00 ms'),
    );
  });

  it('logs errors with their HTTP status and rethrows without swallowing', async () => {
    const interceptor = new LoggingInterceptor();
    const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();

    const next: CallHandler = {
      handle: () => throwError(() => new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED)),
    };

    await expect(
      lastValueFrom(interceptor.intercept(createHttpContext('GET', '/auth/me', 200), next)),
    ).rejects.toThrow('Unauthorized');

    expect(logSpy).toHaveBeenCalledWith(expect.stringMatching(/^GET \/auth\/me 401 - \d+\.\d{2} ms$/));
  });
});
