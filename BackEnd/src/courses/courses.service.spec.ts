import { ForbiddenException } from '@nestjs/common';
import { CoursesService } from './courses.service';

describe('CoursesService (Phase 2 Optimizations)', () => {
  const sampleCourse = {
    id: 'course-1',
    title: 'Drone Mapping',
    price: 5000,
    lessons: [
      { id: 'l1', title: 'Intro', order: 1, documents: [{ id: 'd1', fileKey: 'k1', fileType: 'application/pdf', filename: 'a.pdf' }] },
      { id: 'l2', title: 'Advanced', order: 2, documents: [{ id: 'd2', fileKey: 'k2', fileType: 'application/pdf', filename: 'b.pdf' }] },
    ],
  };

  let coursesRepository: { findById: jest.Mock };
  let courseProgressRepository: {
    checkUserEnrollment: jest.Mock;
    findByUserAndCourse: jest.Mock;
    saveProgress: jest.Mock;
    findCertificate: jest.Mock;
    saveCertificate: jest.Mock;
  };
  let storageService: { getSignedUrl: jest.Mock };
  let service: CoursesService;

  beforeEach(() => {
    coursesRepository = { findById: jest.fn().mockResolvedValue(sampleCourse) };
    courseProgressRepository = {
      checkUserEnrollment: jest.fn().mockResolvedValue(true),
      findByUserAndCourse: jest.fn().mockResolvedValue({
        id: 'u1_course-1',
        userId: 'u1',
        courseId: 'course-1',
        completedLessonIds: ['l1'],
        isCompleted: false,
      }),
      saveProgress: jest.fn(),
      findCertificate: jest.fn(),
      saveCertificate: jest.fn(),
    };
    storageService = { getSignedUrl: jest.fn().mockResolvedValue('https://signed.example/doc') };

    service = new CoursesService(
      coursesRepository as any,
      courseProgressRepository as any,
      {} as any,
      storageService as any,
    );
  });

  it('fetches course once and enforces sequential locking on getLessonDocumentAccessUrl', async () => {
    // Unlocked lesson 1
    const res = await service.getLessonDocumentAccessUrl('course-1', 'l1', 'd1', { uid: 'u1', role: 'student' });
    expect(res).toEqual({ url: 'https://signed.example/doc', fileType: 'application/pdf', filename: 'a.pdf' });
    expect(coursesRepository.findById).toHaveBeenCalledTimes(1);
    expect(courseProgressRepository.checkUserEnrollment).toHaveBeenCalledTimes(1);

    // Locked lesson 2 (l1 completed -> actually unlocked; test l2 when l1 NOT completed)
    courseProgressRepository.findByUserAndCourse.mockResolvedValueOnce({
      id: 'u1_course-1',
      userId: 'u1',
      courseId: 'course-1',
      completedLessonIds: [],
      isCompleted: false,
    });

    await expect(
      service.getLessonDocumentAccessUrl('course-1', 'l2', 'd2', { uid: 'u1', role: 'student' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects getLessonDocumentAccessUrl and getCourseCertificate for unenrolled users', async () => {
    courseProgressRepository.checkUserEnrollment.mockResolvedValue(false);

    await expect(
      service.getLessonDocumentAccessUrl('course-1', 'l1', 'd1', { uid: 'u2', role: 'student' }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.getCourseCertificate('course-1', { uid: 'u2', role: 'student' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('returns progress format and blocks incomplete certificate', async () => {
    const progress = await service.getCourseProgress('course-1', { uid: 'u1', role: 'student' });
    expect(progress).toMatchObject({
      isEnrolled: true,
      canAccess: true,
      courseId: 'course-1',
      totalLessons: 2,
      completedLessonIds: ['l1'],
      unlockedLessonIds: ['l1', 'l2'],
      progressPercentage: 50,
      isCompleted: false,
    });

    await expect(service.getCourseCertificate('course-1', { uid: 'u1', role: 'student' })).rejects.toThrow(
      ForbiddenException,
    );
  });
});
