import * as crypto from 'crypto';
import { BadRequestException } from '@nestjs/common';
import { PaymentsService } from './payments.service';

describe('PaymentsService (Phase 2 Optimizations)', () => {
  let paymentsRepository: any;
  let coursesRepository: any;
  let service: PaymentsService;

  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      RAZORPAY_KEY_ID: 'rzp_test_123',
      RAZORPAY_KEY_SECRET: 'secret_abc',
    };

    paymentsRepository = {
      findEnrollment: jest.fn().mockResolvedValue(null),
      findOrderByRazorpayId: jest.fn().mockResolvedValue({
        id: 'order_rzp_1',
        razorpayOrderId: 'order_rzp_1',
        userId: 'u1',
        courseId: 'c1',
        amount: 5000,
        currency: 'INR',
        studentDetails: { name: 'Test', email: 't@example.com', phone: '9999999999' },
      }),
      findOrderById: jest.fn(),
      updateOrderStatus: jest.fn().mockResolvedValue(undefined),
      createEnrollment: jest.fn().mockImplementation(async (e) => e),
      findEnrollmentsByUserId: jest.fn().mockResolvedValue([
        { id: 'u1_c1', userId: 'u1', courseId: 'c1', status: 'active' },
      ]),
      findPaidOrdersByUserId: jest.fn().mockResolvedValue([]),
      getCourseProgressBatch: jest.fn().mockResolvedValue(
        new Map([['c1', { completedLessonIds: ['l1'] }]]),
      ),
    };

    coursesRepository = {
      findById: jest.fn().mockResolvedValue({
        id: 'c1',
        title: 'Drone 101',
        thumbnailUrl: 'https://img',
        lessons: [
          { id: 'l1', title: 'Intro', order: 1 },
          { id: 'l2', title: 'Flight', order: 2 },
        ],
      }),
      findByIds: jest.fn().mockResolvedValue(
        new Map([
          [
            'c1',
            {
              id: 'c1',
              title: 'Drone 101',
              thumbnailUrl: 'https://img',
              lessons: [
                { id: 'l1', title: 'Intro', order: 1 },
                { id: 'l2', title: 'Flight', order: 2 },
              ],
            },
          ],
        ]),
      ),
      incrementEnrollmentCount: jest.fn().mockResolvedValue(undefined),
    };

    service = new PaymentsService(paymentsRepository, coursesRepository);
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('batches course and progress lookups in getMyEnrollments', async () => {
    const res = await service.getMyEnrollments('u1');
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({
      courseId: 'c1',
      progress: 50,
      completedLessonsCount: 1,
      totalLessonsCount: 2,
      lastLessonTitle: 'Flight',
    });
    expect(coursesRepository.findByIds).toHaveBeenCalledTimes(1);
    expect(paymentsRepository.getCourseProgressBatch).toHaveBeenCalledTimes(1);
    expect(coursesRepository.findById).not.toHaveBeenCalled();
  });

  it('reuses prefetched documents on verifyPayment and deduplicates concurrent processing', async () => {
    const signature = crypto
      .createHmac('sha256', 'secret_abc')
      .update('order_rzp_1|pay_123')
      .digest('hex');

    const [r1, r2] = await Promise.all([
      service.verifyPayment('u1', {
        courseId: 'c1',
        razorpay_order_id: 'order_rzp_1',
        razorpay_payment_id: 'pay_123',
        razorpay_signature: signature,
      }),
      service.verifyPayment('u1', {
        courseId: 'c1',
        razorpay_order_id: 'order_rzp_1',
        razorpay_payment_id: 'pay_123',
        razorpay_signature: signature,
      }),
    ]);

    expect(r1.success).toBe(true);
    expect(r2.success).toBe(true);
    expect(paymentsRepository.findOrderById).not.toHaveBeenCalled();
    expect(coursesRepository.incrementEnrollmentCount).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid Razorpay signature without enrolling', async () => {
    await expect(
      service.verifyPayment('u1', {
        courseId: 'c1',
        razorpay_order_id: 'order_rzp_1',
        razorpay_payment_id: 'pay_123',
        razorpay_signature: 'invalid_sig',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(paymentsRepository.createEnrollment).not.toHaveBeenCalled();
  });
});
