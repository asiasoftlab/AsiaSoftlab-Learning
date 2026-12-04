import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { FirebaseService } from './firebase.service';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

jest.mock('firebase-admin/app', () => ({
  initializeApp: jest.fn(() => ({ name: '[DEFAULT]' })),
  getApps: jest.fn(() => []),
  getApp: jest.fn(() => ({ name: '[DEFAULT]' })),
  cert: jest.fn((c) => c),
}));

jest.mock('firebase-admin/auth', () => ({
  getAuth: jest.fn(() => ({ verifySessionCookie: jest.fn() })),
}));

const mockDocGet = jest.fn();
const mockSettings = jest.fn();
jest.mock('firebase-admin/firestore', () => ({
  getFirestore: jest.fn(() => ({
    settings: mockSettings,
    collection: jest.fn(() => ({
      doc: jest.fn(() => ({
        get: mockDocGet,
      })),
    })),
  })),
}));

describe('FirebaseService', () => {
  let service: FirebaseService;

  beforeEach(async () => {
    jest.clearAllMocks();
    (getApps as jest.Mock).mockReturnValue([]);
    mockDocGet.mockResolvedValue({ exists: false });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FirebaseService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'FIREBASE_PROJECT_ID') return 'test-project';
              if (key === 'FIREBASE_CLIENT_EMAIL') return 'test@test.iam.gserviceaccount.com';
              if (key === 'FIREBASE_PRIVATE_KEY') return '-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n';
              return undefined;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<FirebaseService>(FirebaseService);
  });

  it('should initialize Firebase Admin only once and cache Auth & Firestore instances', () => {
    service.onModuleInit();
    expect(initializeApp).toHaveBeenCalledTimes(1);
    expect(mockSettings).toHaveBeenCalledWith({ ignoreUndefinedProperties: true });

    const auth1 = service.getAuth();
    const auth2 = service.getAuth();
    const db1 = service.getFirestore();
    const db2 = service.getFirestore();

    expect(auth1).toBe(auth2);
    expect(db1).toBe(db2);
    expect(getAuth).toHaveBeenCalledTimes(1);
    expect(getFirestore).toHaveBeenCalledTimes(1);

    // Subsequent onModuleInit call should not re-initialize
    (getApps as jest.Mock).mockReturnValue([{ name: '[DEFAULT]' }]);
    service.onModuleInit();
    expect(initializeApp).toHaveBeenCalledTimes(1);
    expect(getApp).not.toHaveBeenCalled();
  });

  it('should handle Firestore warmup failure gracefully without throwing', async () => {
    service.onModuleInit();
    mockDocGet.mockRejectedValueOnce(new Error('Simulated network failure'));

    await expect(service.warmupFirestore()).resolves.toBeUndefined();
  });
});
