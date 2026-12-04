import { Injectable, OnModuleInit, OnApplicationBootstrap, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { initializeApp, getApps, getApp, cert, App } from 'firebase-admin/app';
import { getAuth, Auth } from 'firebase-admin/auth';
import { getFirestore, Firestore } from 'firebase-admin/firestore';

@Injectable()
export class FirebaseService implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger(FirebaseService.name);
  private appInstance: App | null = null;
  private authInstance: Auth | null = null;
  private firestoreInstance: Firestore | null = null;
  private readonly slowQueryThresholdMs: number;

  constructor(private readonly configService: ConfigService) {
    const rawThreshold = this.configService.get<string>('SLOW_QUERY_THRESHOLD_MS');
    const parsed = Number(rawThreshold);
    this.slowQueryThresholdMs = Number.isFinite(parsed) && parsed > 0 ? parsed : 200;
  }

  onModuleInit() {
    this.initializeFirebase();
  }

  onApplicationBootstrap() {
    // Run lightweight Firestore warmup without blocking application startup
    void this.warmupFirestore();
  }

  private initializeFirebase(): void {
    if (this.appInstance && this.authInstance && this.firestoreInstance) {
      return;
    }

    const start = performance.now();
    const existingApps = getApps();

    if (!existingApps.length) {
      const projectId = this.configService.get<string>('FIREBASE_PROJECT_ID');
      const clientEmail = this.configService.get<string>('FIREBASE_CLIENT_EMAIL');
      const privateKey = this.configService.get<string>('FIREBASE_PRIVATE_KEY')?.replace(/\\n/g, '\n');

      this.logger.log(`Firebase config present - projectId: ${!!projectId}, clientEmail: ${!!clientEmail}, privateKey: ${!!privateKey}`);

      if (projectId && clientEmail && privateKey) {
        this.appInstance = initializeApp({
          credential: cert({
            projectId,
            clientEmail,
            privateKey,
          }),
        });
        this.logger.log('Firebase Admin initialized successfully with credentials.');
      } else {
        this.logger.warn(
          'Firebase Admin initialized without credentials (falling back to application default). Ensure FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY are set.',
        );
        this.appInstance = initializeApp();
      }
    } else {
      this.appInstance = getApp();
    }

    this.authInstance = getAuth(this.appInstance);
    this.firestoreInstance = getFirestore(this.appInstance);

    try {
      this.firestoreInstance.settings({ ignoreUndefinedProperties: true });
    } catch (error: any) {
      // Firestore throws if settings() is called after the instance has already been used
      this.logger.debug(`Firestore settings already configured: ${error?.message || 'skipped'}`);
    }

    const durationMs = (performance.now() - start).toFixed(2);
    this.logger.log(`[STARTUP] Firebase initialization: ${durationMs} ms`);
  }

  async warmupFirestore(): Promise<void> {
    const start = performance.now();
    try {
      await this.getFirestore().collection('_warmup').doc('ping').get();
      const durationMs = (performance.now() - start).toFixed(2);
      this.logger.log(`[WARMUP] Firestore connectivity check succeeded in ${durationMs} ms`);
    } catch (error: any) {
      const durationMs = (performance.now() - start).toFixed(2);
      this.logger.warn(
        `[WARMUP] Firestore warmup failed after ${durationMs} ms (continuing normally): ${error?.message || 'Unknown error'}`,
      );
    }
  }

  getAuth(): Auth {
    if (!this.authInstance) {
      this.initializeFirebase();
    }
    return this.authInstance!;
  }

  getFirestore(): Firestore {
    if (!this.firestoreInstance) {
      this.initializeFirebase();
    }
    return this.firestoreInstance!;
  }

  async measureQuery<T>(operation: string, collection: string, fn: () => Promise<T>): Promise<T> {
    const start = performance.now();
    try {
      const result = await fn();
      const durationMs = performance.now() - start;
      const formatted = durationMs.toFixed(2);

      if (durationMs > this.slowQueryThresholdMs) {
        this.logger.warn(
          `[SLOW QUERY > ${this.slowQueryThresholdMs}ms] ${operation} on ${collection} - ${formatted} ms`,
        );
      } else {
        this.logger.debug(`[FIRESTORE] ${operation} on ${collection} - ${formatted} ms`);
      }

      return result;
    } catch (error: any) {
      const durationMs = (performance.now() - start).toFixed(2);
      this.logger.error(
        `[FIRESTORE ERROR] ${operation} on ${collection} failed after ${durationMs} ms: ${error?.message || 'Unknown error'}`,
      );
      throw error;
    }
  }
}
