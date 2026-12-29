import { PrismaClient, AttendanceStatus, GradeWorkType, StudentStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding MaktabOS demo school...');

  const passwordHash = await bcrypt.hash('Demo1234!', 10);

  // 1. Platform Super-Admin (schoolId = null)
  await prisma.user.upsert({
    where: { login: 'platform.admin' },
    update: {},
    create: {
      login: 'platform.admin',
      passwordHash,
      mustChangePassword: false,
      firstName: 'Platform',
      lastName: 'Admin',
      email: 'platform@maktabos.uz',
      locale: 'uz-Latn',
    },
  });

  // 2. Demo School (SaaS Tenant #1)
  const school = await prisma.school.upsert({
    where: { slug: 'novator' },
    update: {},
    create: {
      slug: 'novator',
      name: 'MaktabOS Demo International School',
      primaryColor: '#1D4ED8',
      accentColor: '#F97316',
      defaultLocale: 'uz-Latn',
      gradingSystem: 'FIVE_POINT',
      journalLockMidnight: true,
      kidsModeMaxGrade: 4,
    },
  });

  // 3. Branch, Building, Rooms
  const branch = await prisma.branch.create({
    data: {
      schoolId: school.id,
      name: 'Asosiy filial (Toshkent)',
      address: 'Chilonzor tumani, Bunyodkor ko\'chasi 12',
      phone: '+998712000001',
    },
  });

  const building = await prisma.building.create({
    data: {
      schoolId: school.id,
      branchId: branch.id,
      name: 'A-bino',
      floorCount: 3,
    },
  });

  const room101 = await prisma.room.create({
    data: { schoolId: school.id, buildingId: building.id, name: '101', floor: 1, capacity: 24 },
  });
  const room203 = await prisma.room.create({
    data: { schoolId: school.id, buildingId: building.id, name: '203', floor: 2, capacity: 24 },
  });

  // 4. Academic Year & Quarters
  const year = await prisma.academicYear.create({
    data: {
      schoolId: school.id,
      name: '2026-2027',
      startDate: new Date('2026-09-02'),
      endDate: new Date('2027-05-25'),
      isCurrent: true,
      quarters: {
        create: [
          { number: 1, name: '1-chorak', startDate: new Date('2026-09-02'), endDate: new Date('2026-11-03') },
          { number: 2, name: '2-chorak', startDate: new Date('2026-11-10'), endDate: new Date('2026-12-28') },
          { number: 3, name: '3-chorak', startDate: new Date('2027-01-11'), endDate: new Date('2027-03-20') },
          { number: 4, name: '4-chorak', startDate: new Date('2027-03-28'), endDate: new Date('2027-05-25') },
        ],
      },
    },
  });

  // 5. System Roles
  const roleDefs = [
    { slug: 'super_admin', uzL: 'Rahbariyat', uzC: 'Раҳбарият', ru: 'Руководство', en: 'Management' },
    { slug: 'deputy', uzL: "O'rinbosar", uzC: 'Ўринбосар', ru: 'Завуч', en: 'Deputy' },
    { slug: 'teacher', uzL: 'Ustoz', uzC: 'Устоз', ru: 'Учитель', en: 'Teacher' },
    { slug: 'parent', uzL: 'Ota-ona', uzC: 'Ота-она', ru: 'Родитель', en: 'Parent' },
    { slug: 'student', uzL: "O'quvchi", uzC: 'Ўқувчи', ru: 'Ученик', en: 'Student' },
    { slug: 'finance_manager', uzL: 'Moliya menejeri', uzC: 'Молия менежери', ru: 'Фин. менеджер', en: 'Finance Manager' },
    { slug: 'hr_manager', uzL: 'HR menejeri', uzC: 'ҲР менежери', ru: 'HR менеджер', en: 'HR Manager' },
    { slug: 'chef', uzL: 'Oshpaz', uzC: 'Ошпаз', ru: 'Повар', en: 'Chef' },
    { slug: 'warehouse_keeper', uzL: 'Omborchi', uzC: 'Омборчи', ru: 'Кладовщик', en: 'Warehouse Keeper' },
  ];

  const roles: Record<string, string> = {};
  for (const r of roleDefs) {
    const created = await prisma.role.upsert({
      where: { schoolId_slug: { schoolId: school.id, slug: r.slug } },
      update: {},
      create: {
        schoolId: school.id,
        slug: r.slug,
        nameUzLatn: r.uzL,
        nameUzCyrl: r.uzC,
        nameRu: r.ru,
        nameEn: r.en,
        isSystem: true,
      },
    });
    roles[r.slug] = created.id;
  }

  // 6. Demo Users (Director, Teacher, Parent, Students)
  const director = await prisma.user.upsert({
    where: { login: 'director' },
    update: {},
    create: {
      schoolId: school.id,
      login: 'director',
      passwordHash,
      mustChangePassword: false,
      firstName: 'Anvar',
      lastName: 'Karimov',
      phone: '+998901000001',
      email: 'director@novator.uz',
      roles: { create: [{ roleId: roles.super_admin }] },
    },
  });

  const teacher = await prisma.user.upsert({
    where: { login: 'ustoz' },
    update: {},
    create: {
      schoolId: school.id,
      login: 'ustoz',
      passwordHash,
      mustChangePassword: false,
      firstName: 'Dilnoza',
      lastName: 'Alieva',
      phone: '+998902220010',
      roles: { create: [{ roleId: roles.teacher }] },
    },
  });

  const parent = await prisma.user.upsert({
    where: { login: 'otaona' },
    update: {},
    create: {
      schoolId: school.id,
      login: 'otaona',
      passwordHash,
      mustChangePassword: false,
      firstName: 'Nodira',
      lastName: 'Karimova',
      phone: '+998901110001',
      roles: { create: [{ roleId: roles.parent }] },
    },
  });

  // 7. Subjects
  const math = await prisma.subject.create({
    data: { schoolId: school.id, nameUzLatn: 'Matematika', nameUzCyrl: 'Математика', nameRu: 'Математика', nameEn: 'Mathematics', isHardSubject: true, isSplittable: true },
  });
  const english = await prisma.subject.create({
    data: { schoolId: school.id, nameUzLatn: 'Ingliz tili', nameUzCyrl: 'Инглиз тили', nameRu: 'Английский язык', nameEn: 'English', isSplittable: true },
  });
  const motherTongue = await prisma.subject.create({
    data: { schoolId: school.id, nameUzLatn: 'Ona tili', nameUzCyrl: 'Она тили', nameRu: 'Родной язык', nameEn: 'Native Language' },
  });
  const informatics = await prisma.subject.create({
    data: { schoolId: school.id, nameUzLatn: 'Informatika', nameUzCyrl: 'Информатика', nameRu: 'Информатика', nameEn: 'Computer Science' },
  });

  // 8. Classes (5-A and 1-A)
  const class5A = await prisma.schoolClass.create({
    data: {
      schoolId: school.id,
      branchId: branch.id,
      academicYearId: year.id,
      name: '5-A',
      gradeLevel: 5,
      capacity: 24,
      homeroomTeacherId: teacher.id,
    },
  });

  const class1A = await prisma.schoolClass.create({
    data: {
      schoolId: school.id,
      branchId: branch.id,
      academicYearId: year.id,
      name: '1-A',
      gradeLevel: 1,
      capacity: 24,
    },
  });

  // 9. Students (Sevara in 5-A, Amir in 1-A + classmates)
  const studentSevaraUser = await prisma.user.upsert({
    where: { login: 'oquvchi' },
    update: {},
    create: {
      schoolId: school.id,
      login: 'oquvchi',
      passwordHash,
      mustChangePassword: false,
      firstName: 'Sevara',
      lastName: 'Karimova',
      middleName: 'Anvar qizi',
      roles: { create: [{ roleId: roles.student }] },
    },
  });

  const sevaraProfile = await prisma.studentProfile.upsert({
    where: { userId: studentSevaraUser.id },
    update: {},
    create: {
      schoolId: school.id,
      userId: studentSevaraUser.id,
      studentCode: '26-0001',
      classId: class5A.id,
      status: StudentStatus.STUDYING,
      spendablePoints: 24,
      lifetimePoints: 34,
    },
  });

  const studentAmirUser = await prisma.user.upsert({
    where: { login: 'karimov.amir' },
    update: {},
    create: {
      schoolId: school.id,
      login: 'karimov.amir',
      passwordHash,
      mustChangePassword: false,
      firstName: 'Amir',
      lastName: 'Karimov',
      middleName: 'Farhod o\'g\'li',
      roles: { create: [{ roleId: roles.student }] },
    },
  });

  const amirProfile = await prisma.studentProfile.upsert({
    where: { userId: studentAmirUser.id },
    update: {},
    create: {
      schoolId: school.id,
      userId: studentAmirUser.id,
      studentCode: '26-0002',
      classId: class1A.id,
      status: StudentStatus.STUDYING,
      totalStars: 13,
      spendablePoints: 13,
      lifetimePoints: 13,
    },
  });

  // Link parent Nodira to both Sevara (5-A) & Amir (1-A)
  await prisma.parentStudent.upsert({
    where: { parentId_studentId: { parentId: parent.id, studentId: sevaraProfile.id } },
    update: {},
    create: { parentId: parent.id, studentId: sevaraProfile.id, relationship: 'MOTHER' },
  });
  await prisma.parentStudent.upsert({
    where: { parentId_studentId: { parentId: parent.id, studentId: amirProfile.id } },
    update: {},
    create: { parentId: parent.id, studentId: amirProfile.id, relationship: 'MOTHER' },
  });

  // 10. Timetable & Sample Lesson + Attendance + Grades + Homework + Behavior Notes
  const slot1 = await prisma.timetableSlot.create({
    data: {
      schoolId: school.id,
      classId: class5A.id,
      subjectId: math.id,
      teacherId: teacher.id,
      roomId: room203.id,
      dayOfWeek: 1,
      slotNumber: 1,
      startTime: '08:30',
      endTime: '09:10',
    },
  });

  await prisma.timetableSlot.createMany({
    data: [
      { schoolId: school.id, classId: class5A.id, subjectId: english.id, teacherId: teacher.id, roomId: room203.id, dayOfWeek: 1, slotNumber: 2, startTime: '09:15', endTime: '09:55' },
      { schoolId: school.id, classId: class5A.id, subjectId: motherTongue.id, teacherId: teacher.id, roomId: room203.id, dayOfWeek: 2, slotNumber: 1, startTime: '08:30', endTime: '09:10' },
      { schoolId: school.id, classId: class5A.id, subjectId: informatics.id, teacherId: teacher.id, roomId: room101.id, dayOfWeek: 3, slotNumber: 2, startTime: '09:15', endTime: '09:55' },
    ],
  });

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const lesson = await prisma.lessonInstance.create({
    data: {
      schoolId: school.id,
      timetableSlotId: slot1.id,
      date: today,
      topic: "Kasrlarni qo'shish va ayirish",
    },
  });

  await prisma.attendance.create({
    data: {
      schoolId: school.id,
      lessonInstanceId: lesson.id,
      studentId: sevaraProfile.id,
      status: AttendanceStatus.PRESENT,
      markedById: teacher.id,
    },
  });

  await prisma.grade.createMany({
    data: [
      { schoolId: school.id, lessonInstanceId: lesson.id, studentId: sevaraProfile.id, subjectId: math.id, workType: GradeWorkType.CLASSWORK, value: 5, date: today, gradedById: teacher.id },
      { schoolId: school.id, lessonInstanceId: lesson.id, studentId: sevaraProfile.id, subjectId: english.id, workType: GradeWorkType.HOMEWORK, value: 4, date: today, gradedById: teacher.id },
    ],
  });

  const hw = await prisma.homework.create({
    data: {
      schoolId: school.id,
      classId: class5A.id,
      subjectId: math.id,
      authorId: teacher.id,
      title: "Kasrlarni qo'shish, 124–128-mashqlar",
      description: 'Darslikdagi 124 dan 128 gacha misollarni daftarga yeching.',
      dueDate: new Date(Date.now() + 2 * 86400000),
      targetMode: 'CLASS',
      telegramReminder: true,
    },
  });

  await prisma.homeworkSubmission.create({
    data: {
      homeworkId: hw.id,
      studentId: sevaraProfile.id,
      status: 'PENDING',
    },
  });

  await prisma.behaviorNote.createMany({
    data: [
      { schoolId: school.id, studentId: sevaraProfile.id, authorId: teacher.id, title: 'Darsda faol qatnashdi', points: 5, isPositive: true, context: 'IN_CLASS' },
      { schoolId: school.id, studentId: sevaraProfile.id, authorId: teacher.id, title: "Do'stiga yordam berdi", points: 3, isPositive: true, context: 'IN_CLASS' },
      { schoolId: school.id, studentId: amirProfile.id, authorId: teacher.id, title: "Vazifani a'lo bajardi", points: 5, isPositive: true, context: 'SCHOOL_GROUNDS' },
    ],
  });

  await prisma.gift.createMany({
    data: [
      { schoolId: school.id, name: 'Maktab ruchkasi', pointsCost: 10, stock: 40 },
      { schoolId: school.id, name: 'Bloknot', pointsCost: 15, stock: 25 },
      { schoolId: school.id, name: 'Kinoga chipta', pointsCost: 40, stock: 8 },
      { schoolId: school.id, name: 'Bir kunlik sayohat', pointsCost: 90, stock: 5 },
    ],
  });

  console.log('Seed completed! Demo accounts (password: Demo1234!):');
  console.log('  - platform.admin (Platform Super-Admin)');
  console.log('  - director       (Rahbariyat)');
  console.log('  - ustoz          (Ustoz — Alieva Dilnoza)');
  console.log('  - otaona         (Ota-ona — Karimova Nodira)');
  console.log('  - oquvchi        (O\'quvchi 5-A — Karimova Sevara)');
  console.log(`  - School slug: ${school.slug}, Director ID: ${director.id}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
