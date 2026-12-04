import { AssessmentsService } from './assessments.service';

describe('AssessmentsService (Phase 2 Optimizations)', () => {
  let assessmentsRepository: any;
  let service: AssessmentsService;

  beforeEach(() => {
    assessmentsRepository = {
      findAll: jest.fn(),
      findAllSummaries: jest.fn().mockResolvedValue([
        { id: 'a1', title: 'Exam 1', courseId: 'c1', courseTitle: 'Course 1', userStatus: 'completed', userScore: 90 },
        { id: 'a2', title: 'Exam 2', courseId: 'c2', courseTitle: 'Course 2', userStatus: 'in_progress' },
      ]),
      getSubmissionsByUserId: jest.fn().mockResolvedValue([
        { id: 's1', assessmentId: 'a1', passed: true, score: 90, userName: 'Alice', userEmail: 'a@example.com' },
        { id: 's2', assessmentId: 'a2', passed: false, score: 40 },
      ]),
      findCourseCertificatesByUserId: jest.fn().mockResolvedValue([
        { id: 'cert_course_c1_u1', courseId: 'c1', courseTitle: 'Course 1', certificateNumber: 'ASVA-C1-U1' },
      ]),
    };

    service = new AssessmentsService(assessmentsRepository, {} as any);
  });

  it('uses findAllSummaries instead of findAll in getStats', async () => {
    const stats = await service.getStats();
    expect(stats).toEqual({
      totalAssessments: 2,
      completed: 1,
      inProgress: 1,
      notStarted: 0,
      failed: 0,
      averageScore: 90,
    });
    expect(assessmentsRepository.findAllSummaries).toHaveBeenCalledTimes(1);
    expect(assessmentsRepository.findAll).not.toHaveBeenCalled();
  });

  it('uses parallel summary queries in getCertificatesForUser and filters passed submissions', async () => {
    const certs = await service.getCertificatesForUser({ uid: 'u1', displayName: 'Alice' });
    expect(certs).toHaveLength(2);
    expect(certs[0].id).toBe('cert_course_c1_u1');
    expect(certs[1]).toMatchObject({
      id: 'cert_s1',
      assessmentId: 'a1',
      courseTitle: 'Course 1',
      score: 90,
    });
    expect(assessmentsRepository.findAllSummaries).toHaveBeenCalledTimes(1);
    expect(assessmentsRepository.findAll).not.toHaveBeenCalled();
  });
});
