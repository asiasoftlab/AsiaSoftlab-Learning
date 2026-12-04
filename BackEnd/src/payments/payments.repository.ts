import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { FirebaseService } from '../firebase/firebase.service';
import { PaymentOrder } from './entities/order.entity';
import { Enrollment } from './entities/enrollment.entity';

@Injectable()
export class PaymentsRepository {
  private readonly ordersCollection = 'orders';
  private readonly enrollmentsCollection = 'enrollments';

  constructor(private readonly firebaseService: FirebaseService) {}

  async saveOrder(order: PaymentOrder): Promise<PaymentOrder> {
    try {
      const db = this.firebaseService.getFirestore();
      const docRef = db.collection(this.ordersCollection).doc(order.id);
      
      const payload: any = {
        ...order,
        createdAt: order.createdAt || new Date(),
        updatedAt: order.updatedAt || new Date(),
      };

      Object.keys(payload).forEach((key) => {
        if (payload[key] === undefined) {
          delete payload[key];
        }
      });

      await docRef.set(payload);
      return order;
    } catch (error: any) {
      console.error('Error saving order to Firestore:', error);
      throw new InternalServerErrorException('Failed to save payment order');
    }
  }

  async findOrderByRazorpayId(razorpayOrderId: string): Promise<PaymentOrder | null> {
    try {
      const db = this.firebaseService.getFirestore();
      const snapshot = await this.firebaseService.measureQuery(
        'findOrderByRazorpayId',
        this.ordersCollection,
        () =>
          db
            .collection(this.ordersCollection)
            .where('razorpayOrderId', '==', razorpayOrderId)
            .limit(1)
            .get(),
      );
      if (snapshot.empty) {
        return null;
      }
      const doc = snapshot.docs[0];
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        createdAt: data?.createdAt?.toDate ? data.createdAt.toDate() : data?.createdAt,
        updatedAt: data?.updatedAt?.toDate ? data.updatedAt.toDate() : data?.updatedAt,
      } as PaymentOrder;
    } catch (error: any) {
      console.error('Error finding order in Firestore:', error);
      throw new InternalServerErrorException('Failed to retrieve payment order');
    }
  }

  async findOrderById(orderId: string): Promise<PaymentOrder | null> {
    try {
      const db = this.firebaseService.getFirestore();
      const doc = await this.firebaseService.measureQuery('findOrderById', this.ordersCollection, () =>
        db.collection(this.ordersCollection).doc(orderId).get(),
      );
      if (!doc.exists) {
        return null;
      }
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        createdAt: data?.createdAt?.toDate ? data.createdAt.toDate() : data?.createdAt,
        updatedAt: data?.updatedAt?.toDate ? data.updatedAt.toDate() : data?.updatedAt,
      } as PaymentOrder;
    } catch (error: any) {
      console.error('Error finding order by ID:', error);
      throw new InternalServerErrorException('Failed to retrieve payment order');
    }
  }



  async updateOrderStatus(
    orderId: string,
    status: 'paid' | 'failed' | 'cancelled',
    paymentId?: string,
    signature?: string,
  ): Promise<void> {
    try {
      const db = this.firebaseService.getFirestore();
      const docRef = db.collection(this.ordersCollection).doc(orderId);
      const updateData: any = {
        status,
        updatedAt: new Date(),
      };
      if (paymentId) updateData.razorpayPaymentId = paymentId;
      if (signature) updateData.razorpaySignature = signature;

      await docRef.set(updateData, { merge: true });
    } catch (error: any) {
      console.error('Error updating order status in Firestore:', error);
      throw new InternalServerErrorException('Failed to update order status');
    }
  }

  async createEnrollment(enrollment: Enrollment): Promise<Enrollment> {
    try {
      const db = this.firebaseService.getFirestore();
      // Use composite key `${userId}_${courseId}` to guarantee duplicate prevention at DB level
      const docId = enrollment.id || `${enrollment.userId}_${enrollment.courseId}`;
      const docRef = db.collection(this.enrollmentsCollection).doc(docId);

      const payload: any = {
        ...enrollment,
        id: docId,
        enrolledAt: enrollment.enrolledAt || new Date(),
        updatedAt: enrollment.updatedAt || new Date(),
      };

      Object.keys(payload).forEach((key) => {
        if (payload[key] === undefined) {
          delete payload[key];
        }
      });

      await docRef.set(payload);
      return { ...enrollment, id: docId };
    } catch (error: any) {
      console.error('Error creating enrollment in Firestore:', error);
      throw new InternalServerErrorException('Failed to record course enrollment');
    }
  }

  async findEnrollment(userId: string, courseId: string): Promise<Enrollment | null> {
    try {
      const db = this.firebaseService.getFirestore();
      const docId = `${userId}_${courseId}`;
      const doc = await this.firebaseService.measureQuery(
        'findEnrollment',
        this.enrollmentsCollection,
        () => db.collection(this.enrollmentsCollection).doc(docId).get(),
      );
      if (!doc.exists) {
        return null;
      }
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        enrolledAt: data?.enrolledAt?.toDate ? data.enrolledAt.toDate() : data?.enrolledAt,
        updatedAt: data?.updatedAt?.toDate ? data.updatedAt.toDate() : data?.updatedAt,
      } as Enrollment;
    } catch (error: any) {
      console.error('Error checking enrollment in Firestore:', error);
      throw new InternalServerErrorException('Failed to verify course enrollment');
    }
  }

  async findEnrollmentsByUserId(userId: string): Promise<Enrollment[]> {
    try {
      const db = this.firebaseService.getFirestore();
      const snapshot = await this.firebaseService.measureQuery(
        'findEnrollmentsByUserId',
        this.enrollmentsCollection,
        () =>
          db
            .collection(this.enrollmentsCollection)
            .where('userId', '==', userId)
            .where('status', '==', 'active')
            .get(),
      );

      return snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          enrolledAt: data?.enrolledAt?.toDate ? data.enrolledAt.toDate() : data?.enrolledAt,
          updatedAt: data?.updatedAt?.toDate ? data.updatedAt.toDate() : data?.updatedAt,
        } as Enrollment;
      });
    } catch (error: any) {
      console.error('Error retrieving user enrollments:', error);
      throw new InternalServerErrorException('Failed to fetch user enrollments');
    }
  }

  async findAllOrders(): Promise<PaymentOrder[]> {
    try {
      const db = this.firebaseService.getFirestore();
      const snapshot = await db.collection(this.ordersCollection).orderBy('createdAt', 'desc').get();

      return snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          createdAt: data?.createdAt?.toDate ? data.createdAt.toDate() : data?.createdAt,
          updatedAt: data?.updatedAt?.toDate ? data.updatedAt.toDate() : data?.updatedAt,
        } as PaymentOrder;
      });
    } catch (error: any) {
      console.error('Error retrieving all orders:', error);
      throw new InternalServerErrorException('Failed to fetch all orders');
    }
  }

  async findPaidOrderByUserAndCourse(userId: string, courseId: string): Promise<PaymentOrder | null> {
    try {
      const db = this.firebaseService.getFirestore();
      const snapshot = await db
        .collection(this.ordersCollection)
        .where('userId', '==', userId)
        .where('courseId', '==', courseId)
        .where('status', '==', 'paid')
        .limit(1)
        .get();

      if (snapshot.empty) return null;
      const doc = snapshot.docs[0];
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        createdAt: data?.createdAt?.toDate ? data.createdAt.toDate() : data?.createdAt,
        updatedAt: data?.updatedAt?.toDate ? data.updatedAt.toDate() : data?.updatedAt,
      } as PaymentOrder;
    } catch (error) {
      return null;
    }
  }

  async findPaidOrdersByUserId(userId: string): Promise<PaymentOrder[]> {
    try {
      const db = this.firebaseService.getFirestore();
      const snapshot = await this.firebaseService.measureQuery(
        'findPaidOrdersByUserId',
        this.ordersCollection,
        () =>
          db
            .collection(this.ordersCollection)
            .where('userId', '==', userId)
            .where('status', '==', 'paid')
            .get(),
      );

      return snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          createdAt: data?.createdAt?.toDate ? data.createdAt.toDate() : data?.createdAt,
          updatedAt: data?.updatedAt?.toDate ? data.updatedAt.toDate() : data?.updatedAt,
        } as PaymentOrder;
      });
    } catch (error) {
      return [];
    }
  }

  async getCourseProgress(userId: string, courseId: string): Promise<any> {
    try {
      const db = this.firebaseService.getFirestore();
      const doc = await this.firebaseService.measureQuery('getCourseProgress', 'course_progress', () =>
        db.collection('course_progress').doc(`${userId}_${courseId}`).get(),
      );
      return doc.exists ? doc.data() : null;
    } catch {
      return null;
    }
  }

  async getCourseProgressBatch(userId: string, courseIds: string[]): Promise<Map<string, any>> {
    const result = new Map<string, any>();
    const uniqueCourseIds = [...new Set(courseIds.filter(Boolean))];
    if (uniqueCourseIds.length === 0) {
      return result;
    }

    try {
      const db = this.firebaseService.getFirestore();
      const refs = uniqueCourseIds.map((courseId) =>
        db.collection('course_progress').doc(`${userId}_${courseId}`),
      );
      const docs = await this.firebaseService.measureQuery(
        'getCourseProgressBatch(getAll)',
        'course_progress',
        () => db.getAll(...refs),
      );

      docs.forEach((doc, index) => {
        if (doc.exists) {
          result.set(uniqueCourseIds[index], doc.data());
        }
      });
      return result;
    } catch {
      return result;
    }
  }
}

