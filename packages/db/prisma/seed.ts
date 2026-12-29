import { PrismaClient, AttendanceStatus, GradeWorkType, StudentStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const SYSTEM_MODULES = [
  'analytics',
  'users',
  'credentials',
  'roles',
  'data_entry',
  'timetable',
  'tasks',
  'attendance',
  'grades',
  'notes',
  'homework',
  'rewards',
  'exams',
  'report_cards',
  'communication',
  'finance',
  'admissions',
  'hr',
  'lms',
  'library',
  'turnstile',
  'kitchen',
  'warehouse',
  'groups',
  'audit',
  'settings',
] as const;

const CRUD_ACTIONS = ['view', 'create', 'edit', 'delete'] as const;

const ALL_PERMISSIONS = SYSTEM_MODULES.flatMap((mod) =>
  CRUD_ACTIONS.map((action) => `${mod}:${action}`),
);

const expandModules = (mods: string[]) =>
  mods.flatMap((m) => CRUD_ACTIONS.map((a) => `${m}:${a}`));

const ROLE_PERMISSIONS_MAP: Record<string, string[]> = {
  super_admin: ALL_PERMISSIONS,
  deputy: expandModules([
    'analytics',
    'data_entry',
    'timetable',
    'attendance',
    'grades',
    'homework',
    'users',
    'credentials',
    'groups',
    'audit',
    'report_cards',
    'notes',
    'exams',
  ]),
  teacher: [
    ...expandModules(['attendance', 'grades', 'homework', 'notes', 'lms']),
    'timetable:view',
    'report_cards:view',
    'analytics:view',
    'groups:view',
    'exams:view',
    'rewards:view',
  ],
  parent: [
    'attendance:view',
    'grades:view',
    'homework:view',
    'notes:view',
    'timetable:view',
    'report_cards:view',
    'finance:view',
    'rewards:view',
  ],
  student: [
    'homework:view',
    'grades:view',
    'timetable:view',
    'notes:view',
    'rewards:view',
    'attendance:view',
    'report_cards:view',
  ],
  finance_manager: [...expandModules(['finance']), 'analytics:view', 'users:view'],
  hr_manager: [...expandModules(['hr', 'tasks']), 'users:view', 'analytics:view'],
  chef: [...expandModules(['kitchen']), 'warehouse:view'],
  warehouse_keeper: [...expandModules(['warehouse']), 'kitchen:view'],
};

async function main() {
  console.log('Seeding MaktabOS demo school (idempotent)...');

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

  // 3. System Roles + RolePermissions (always upserted safely)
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

    const perms = ROLE_PERMISSIONS_MAP[r.slug] ?? [];
    for (const permission of perms) {
      await prisma.rolePermission.upsert({
        where: { roleId_permission: { roleId: created.id, permission } },
        update: {},
        create: { roleId: created.id, permission },
      });
    }
  }

  // 4. Core demo users (upserted safely)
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
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: director.id, roleId: roles.super_admin } },
    update: {},
    create: { userId: director.id, roleId: roles.super_admin },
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
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: teacher.id, roleId: roles.teacher } },
    update: {},
    create: { userId: teacher.id, roleId: roles.teacher },
  });

  const teacher2 = await prisma.user.upsert({
    where: { login: 'ustoz.jasur' },
    update: {},
    create: {
      schoolId: school.id,
      login: 'ustoz.jasur',
      passwordHash,
      mustChangePassword: false,
      firstName: 'Jasur',
      lastName: 'Rahimov',
      phone: '+998902220011',
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: teacher2.id, roleId: roles.teacher } },
    update: {},
    create: { userId: teacher2.id, roleId: roles.teacher },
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
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: parent.id, roleId: roles.parent } },
    update: {},
    create: { userId: parent.id, roleId: roles.parent },
  });

  // Check if structural data already exists to prevent duplicates on re-seed
  const existingBranches = await prisma.branch.count({ where: { schoolId: school.id } });
  let branch = await prisma.branch.findFirst({ where: { schoolId: school.id } });
  if (existingBranches === 0 || !branch) {
    branch = await prisma.branch.create({
      data: {
        schoolId: school.id,
        name: 'Asosiy filial (Toshkent)',
        address: "Chilonzor tumani, Bunyodkor ko'chasi 12",
        phone: '+998712000001',
      },
    });
  }

  let building = await prisma.building.findFirst({ where: { schoolId: school.id, branchId: branch.id } });
  if (!building) {
    building = await prisma.building.create({
      data: { schoolId: school.id, branchId: branch.id, name: 'A-bino', floorCount: 3 },
    });
  }

  let room101 = await prisma.room.findFirst({ where: { schoolId: school.id, buildingId: building.id, name: '101' } });
  if (!room101) {
    room101 = await prisma.room.create({
      data: { schoolId: school.id, buildingId: building.id, name: '101', floor: 1, capacity: 24 },
    });
  }
  let room203 = await prisma.room.findFirst({ where: { schoolId: school.id, buildingId: building.id, name: '203' } });
  if (!room203) {
    room203 = await prisma.room.create({
      data: { schoolId: school.id, buildingId: building.id, name: '203', floor: 2, capacity: 24 },
    });
  }

  let year = await prisma.academicYear.findFirst({ where: { schoolId: school.id, name: '2026-2027' } });
  if (!year) {
    year = await prisma.academicYear.create({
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
  }

  // Subjects
  const subjectDefs = [
    { nameUzLatn: 'Matematika', nameUzCyrl: 'Математика', nameRu: 'Математика', nameEn: 'Mathematics', isHardSubject: true, isSplittable: true },
    { nameUzLatn: 'Ingliz tili', nameUzCyrl: 'Инглиз тили', nameRu: 'Английский язык', nameEn: 'English', isHardSubject: false, isSplittable: true },
    { nameUzLatn: 'Ona tili', nameUzCyrl: 'Она тили', nameRu: 'Родной язык', nameEn: 'Native Language', isHardSubject: false, isSplittable: false },
    { nameUzLatn: 'Informatika', nameUzCyrl: 'Информатика', nameRu: 'Информатика', nameEn: 'Computer Science', isHardSubject: true, isSplittable: false },
    { nameUzLatn: 'Tarix', nameUzCyrl: 'Тарих', nameRu: 'История', nameEn: 'History', isHardSubject: false, isSplittable: false },
  ];
  const subjects: Record<string, { id: string }> = {};
  for (const s of subjectDefs) {
    let existing = await prisma.subject.findFirst({ where: { schoolId: school.id, nameUzLatn: s.nameUzLatn } });
    if (!existing) {
      existing = await prisma.subject.create({ data: { schoolId: school.id, ...s } });
    }
    subjects[s.nameUzLatn] = existing;
  }

  const math = subjects['Matematika'];
  const english = subjects['Ingliz tili'];
  const motherTongue = subjects['Ona tili'];
  const informatics = subjects['Informatika'];

  // Classes: 5-A and 1-A
  let class5A = await prisma.schoolClass.findFirst({ where: { schoolId: school.id, name: '5-A' } });
  if (!class5A) {
    class5A = await prisma.schoolClass.create({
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
  }

  let class1A = await prisma.schoolClass.findFirst({ where: { schoolId: school.id, name: '1-A' } });
  if (!class1A) {
    class1A = await prisma.schoolClass.create({
      data: {
        schoolId: school.id,
        branchId: branch.id,
        academicYearId: year.id,
        name: '1-A',
        gradeLevel: 1,
        capacity: 24,
      },
    });
  }

  // Students: 8 in 5-A, 4 in 1-A
  const students5ADefs = [
    { login: 'abdullayev.sardor', code: '26-0001', first: 'Sardor', last: 'Abdullayev', middle: "Bahodir o'g'li", pts: 18, lastLogin: new Date() },
    { login: 'ergasheva.madina', code: '26-0002', first: 'Madina', last: 'Ergasheva', middle: 'Doniyor qizi', pts: 26, lastLogin: null },
    { login: 'hasanov.bobur', code: '26-0003', first: 'Bobur', last: 'Hasanov', middle: "Farhod o'g'li", pts: 9, lastLogin: null },
    { login: 'ismoilova.zarina', code: '26-0004', first: 'Zarina', last: 'Ismoilova', middle: "G'ayrat qizi", pts: 21, lastLogin: null },
    { login: 'oquvchi', code: '26-0005', first: 'Sevara', last: 'Karimova', middle: 'Anvar qizi', pts: 24, lastLogin: new Date() },
    { login: 'mirzayev.otabek', code: '26-0006', first: 'Otabek', last: 'Mirzayev', middle: "Bahodir o'g'li", pts: 28, lastLogin: null },
    { login: 'nazarova.nilufar', code: '26-0007', first: 'Nilufar', last: 'Nazarova', middle: 'Doniyor qizi', pts: 15, lastLogin: null },
    { login: 'toshpolatov.jahongir', code: '26-0008', first: 'Jahongir', last: "Toshpo'latov", middle: "Bahodir o'g'li", pts: 12, lastLogin: null },
  ];

  const students1ADefs = [
    { login: 'karimov.amir', code: '26-0101', first: 'Amir', last: 'Karimov', middle: "Farhod o'g'li", stars: 13, lastLogin: null },
    { login: 'aminova.soliha', code: '26-0102', first: 'Soliha', last: 'Aminova', middle: 'Akmal qizi', stars: 11, lastLogin: null },
    { login: 'botirov.imron', code: '26-0103', first: 'Imron', last: 'Botirov', middle: "Sanjar o'g'li", stars: 15, lastLogin: null },
    { login: 'olimova.robiya', code: '26-0104', first: 'Robiya', last: 'Olimova', middle: 'Rustam qizi', stars: 18, lastLogin: null },
  ];

  const studentProfiles5A: Array<{ id: string; code: string }> = [];
  for (const s of students5ADefs) {
    const u = await prisma.user.upsert({
      where: { login: s.login },
      update: {},
      create: {
        schoolId: school.id,
        login: s.login,
        passwordHash,
        mustChangePassword: s.lastLogin === null,
        firstName: s.first,
        lastName: s.last,
        middleName: s.middle,
        lastLoginAt: s.lastLogin,
      },
    });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: u.id, roleId: roles.student } },
      update: {},
      create: { userId: u.id, roleId: roles.student },
    });
    const prof = await prisma.studentProfile.upsert({
      where: { userId: u.id },
      update: {},
      create: {
        schoolId: school.id,
        userId: u.id,
        studentCode: s.code,
        classId: class5A.id,
        status: StudentStatus.STUDYING,
        spendablePoints: s.pts,
        lifetimePoints: s.pts + 10,
      },
    });
    studentProfiles5A.push({ id: prof.id, code: s.code });
  }

  let amirProfileId = '';
  for (const s of students1ADefs) {
    const u = await prisma.user.upsert({
      where: { login: s.login },
      update: {},
      create: {
        schoolId: school.id,
        login: s.login,
        passwordHash,
        mustChangePassword: true,
        firstName: s.first,
        lastName: s.last,
        middleName: s.middle,
      },
    });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: u.id, roleId: roles.student } },
      update: {},
      create: { userId: u.id, roleId: roles.student },
    });
    const prof = await prisma.studentProfile.upsert({
      where: { userId: u.id },
      update: {},
      create: {
        schoolId: school.id,
        userId: u.id,
        studentCode: s.code,
        classId: class1A.id,
        status: StudentStatus.STUDYING,
        totalStars: s.stars,
        spendablePoints: s.stars,
        lifetimePoints: s.stars,
      },
    });
    if (s.login === 'karimov.amir') amirProfileId = prof.id;
  }

  const sevaraProfile = studentProfiles5A.find((p) => p.code === '26-0005')!;

  // Link parent Nodira to both Sevara (5-A) & Amir (1-A)
  await prisma.parentStudent.upsert({
    where: { parentId_studentId: { parentId: parent.id, studentId: sevaraProfile.id } },
    update: {},
    create: { parentId: parent.id, studentId: sevaraProfile.id, relationship: 'MOTHER' },
  });
  await prisma.parentStudent.upsert({
    where: { parentId_studentId: { parentId: parent.id, studentId: amirProfileId } },
    update: {},
    create: { parentId: parent.id, studentId: amirProfileId, relationship: 'MOTHER' },
  });

  // Timetable, lesson instances, attendance, grades, homework, behavior notes, certificates, gifts, audit logs
  const existingSlots = await prisma.timetableSlot.count({ where: { schoolId: school.id } });
  if (existingSlots === 0) {
    const slotDefs = [
      { classId: class5A.id, subjectId: math.id, teacherId: teacher.id, roomId: room203.id, dayOfWeek: 1, slotNumber: 1, startTime: '08:30', endTime: '09:10' },
      { classId: class5A.id, subjectId: english.id, teacherId: teacher2.id, roomId: room203.id, dayOfWeek: 1, slotNumber: 2, startTime: '09:15', endTime: '09:55' },
      { classId: class5A.id, subjectId: motherTongue.id, teacherId: teacher.id, roomId: room203.id, dayOfWeek: 2, slotNumber: 1, startTime: '08:30', endTime: '09:10' },
      { classId: class5A.id, subjectId: informatics.id, teacherId: teacher2.id, roomId: room101.id, dayOfWeek: 3, slotNumber: 2, startTime: '09:15', endTime: '09:55' },
      { classId: class5A.id, subjectId: math.id, teacherId: teacher.id, roomId: room203.id, dayOfWeek: 4, slotNumber: 1, startTime: '08:30', endTime: '09:10' },
      { classId: class5A.id, subjectId: math.id, teacherId: teacher.id, roomId: room203.id, dayOfWeek: 5, slotNumber: 2, startTime: '09:15', endTime: '09:55' },
    ];
    const slot1 = await prisma.timetableSlot.create({ data: { schoolId: school.id, ...slotDefs[0] } });
    for (const s of slotDefs.slice(1)) {
      await prisma.timetableSlot.create({ data: { schoolId: school.id, ...s } });
    }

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

    const sampleGrades = [5, 5, 3, 5, 5, 4, 4, 4];
    for (let i = 0; i < studentProfiles5A.length; i++) {
      const sp = studentProfiles5A[i];
      await prisma.attendance.create({
        data: {
          schoolId: school.id,
          lessonInstanceId: lesson.id,
          studentId: sp.id,
          status:
            i === 6
              ? AttendanceStatus.LATE
              : i === 7
                ? AttendanceStatus.ABSENT
                : AttendanceStatus.PRESENT,
          markedById: teacher.id,
        },
      });
      await prisma.grade.create({
        data: {
          schoolId: school.id,
          lessonInstanceId: lesson.id,
          studentId: sp.id,
          subjectId: math.id,
          workType: GradeWorkType.CLASSWORK,
          value: sampleGrades[i] ?? 4,
          date: today,
          gradedById: teacher.id,
        },
      });
      await prisma.grade.create({
        data: {
          schoolId: school.id,
          studentId: sp.id,
          subjectId: english.id,
          workType: GradeWorkType.HOMEWORK,
          value: i % 2 === 0 ? 5 : 4,
          date: today,
          gradedById: teacher2.id,
        },
      });
    }
  }

  const existingHw = await prisma.homework.count({ where: { schoolId: school.id } });
  if (existingHw === 0) {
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
      data: { homeworkId: hw.id, studentId: sevaraProfile.id, status: 'PENDING' },
    });
  }

  const existingTemplates = await prisma.behaviorTemplate.count({ where: { schoolId: school.id } });
  if (existingTemplates === 0) {
    await prisma.behaviorTemplate.createMany({
      data: [
        {
          schoolId: school.id,
          titleUzLatn: 'Darsda faol qatnashdi',
          titleUzCyrl: 'Дарсда фаол қатнашди',
          titleRu: 'Активно участвовал на уроке',
          titleEn: 'Actively participated in class',
          points: 5,
          isPositive: true,
          contexts: ['IN_CLASS'],
        },
        {
          schoolId: school.id,
          titleUzLatn: "Do'stiga yordam berdi",
          titleUzCyrl: 'Дўстига ёрдам берди',
          titleRu: 'Помог другу',
          titleEn: 'Helped a classmate',
          points: 3,
          isPositive: true,
          contexts: ['IN_CLASS', 'SCHOOL_GROUNDS'],
        },
        {
          schoolId: school.id,
          titleUzLatn: "Vazifani a'lo bajardi",
          titleUzCyrl: 'Вазифани аъло бажарди',
          titleRu: 'Отлично выполнил задание',
          titleEn: 'Completed homework excellently',
          points: 5,
          isPositive: true,
          contexts: ['IN_CLASS'],
        },
        {
          schoolId: school.id,
          titleUzLatn: 'Darsda telefon ishlatdi',
          titleUzCyrl: 'Дарсда телефон ишлатди',
          titleRu: 'Использовал телефон на уроке',
          titleEn: 'Used phone during lesson',
          points: -2,
          isPositive: false,
          contexts: ['IN_CLASS'],
        },
        {
          schoolId: school.id,
          titleUzLatn: 'Uy vazifasini bajarmadi',
          titleUzCyrl: 'Уй вазифасини бажармади',
          titleRu: 'Не выполнил домашнее задание',
          titleEn: 'Did not complete homework',
          points: -1,
          isPositive: false,
          contexts: ['IN_CLASS'],
        },
      ],
    });
  }

  const existingNotes = await prisma.behaviorNote.count({ where: { schoolId: school.id } });
  if (existingNotes === 0) {
    await prisma.behaviorNote.createMany({
      data: [
        { schoolId: school.id, studentId: sevaraProfile.id, authorId: teacher.id, title: 'Darsda faol qatnashdi', points: 5, isPositive: true, context: 'IN_CLASS' },
        { schoolId: school.id, studentId: sevaraProfile.id, authorId: teacher.id, title: "Do'stiga yordam berdi", points: 3, isPositive: true, context: 'IN_CLASS' },
        { schoolId: school.id, studentId: amirProfileId, authorId: teacher.id, title: "Vazifani a'lo bajardi", points: 5, isPositive: true, context: 'SCHOOL_GROUNDS' },
        { schoolId: school.id, studentId: amirProfileId, authorId: teacher.id, title: "Chiroyli o'qidi", points: 3, isPositive: true, context: 'IN_CLASS' },
        { schoolId: school.id, studentId: amirProfileId, authorId: teacher.id, title: 'Darsda shovqin qildi', points: -1, isPositive: false, context: 'IN_CLASS' },
      ],
    });
  }

  const existingCerts = await prisma.certificate.count({ where: { schoolId: school.id, studentId: amirProfileId } });
  if (existingCerts === 0) {
    await prisma.certificate.createMany({
      data: [
        { schoolId: school.id, studentId: amirProfileId, title: 'Eng faol kitobxon', subtitle: 'Noyabr 2026' },
        { schoolId: school.id, studentId: amirProfileId, title: "Matematika bellashuvi (2-o'rin)", subtitle: 'Oktabr 2026' },
      ],
    });
  }

  const existingGifts = await prisma.gift.count({ where: { schoolId: school.id } });
  if (existingGifts === 0) {
    await prisma.gift.createMany({
      data: [
        { schoolId: school.id, name: 'Maktab ruchkasi', pointsCost: 10, stock: 40 },
        { schoolId: school.id, name: 'Bloknot', pointsCost: 15, stock: 25 },
        { schoolId: school.id, name: 'Kinoga chipta', pointsCost: 40, stock: 8 },
        { schoolId: school.id, name: 'Bir kunlik sayohat', pointsCost: 90, stock: 5 },
      ],
    });
  }

  const existingAudit = await prisma.auditLog.count({ where: { schoolId: school.id } });
  if (existingAudit === 0) {
    await prisma.auditLog.createMany({
      data: [
        { schoolId: school.id, userId: director.id, action: 'SCHOOL_INITIALIZED', entity: 'School', entityId: school.id, newValue: { name: school.name } },
        { schoolId: school.id, userId: teacher.id, action: 'LOGIN', entity: 'User', entityId: teacher.id },
        { schoolId: school.id, userId: director.id, action: 'ROLES_CONFIGURED', entity: 'Role', newValue: { rolesCount: roleDefs.length } },
      ],
    });
  }

  // Phase 2: Finance (PaymentPlans, Discounts, Invoices, Payments, Expenses)
  const existingPlans = await prisma.paymentPlan.count({ where: { schoolId: school.id } });
  if (existingPlans === 0) {
    await prisma.paymentPlan.createMany({
      data: [
        { schoolId: school.id, name: "Boshlang'ich (1–4 sinf)", monthlyAmount: BigInt(3500000) },
        { schoolId: school.id, name: 'Yuqori (5–11 sinf)', monthlyAmount: BigInt(4200000) },
      ],
    });
  }

  const existingDiscounts = await prisma.discount.count({ where: { schoolId: school.id } });
  if (existingDiscounts === 0) {
    await prisma.discount.createMany({
      data: [
        { schoolId: school.id, name: "A'lochi (10%)", percent: 10 },
        { schoolId: school.id, name: 'Ikki farzand (15%)', percent: 15 },
      ],
    });
  }

  const existingInvoices = await prisma.invoice.count({ where: { schoolId: school.id } });
  if (existingInvoices === 0 && studentProfiles5A.length >= 4) {
    const inv1 = await prisma.invoice.create({
      data: {
        schoolId: school.id,
        studentId: studentProfiles5A[0].id,
        month: '2026-12',
        amount: BigInt(4200000),
        paidAmount: BigInt(4200000),
        status: 'PAID',
        dueDate: new Date('2026-12-10'),
      },
    });
    await prisma.payment.create({
      data: { invoiceId: inv1.id, amount: BigInt(4200000), method: 'PAYME', externalRef: 'PAYME-DEMO-001' },
    });

    const inv2 = await prisma.invoice.create({
      data: {
        schoolId: school.id,
        studentId: studentProfiles5A[1].id,
        month: '2026-12',
        amount: BigInt(4200000),
        paidAmount: BigInt(4200000),
        status: 'PAID',
        dueDate: new Date('2026-12-10'),
      },
    });
    await prisma.payment.create({
      data: { invoiceId: inv2.id, amount: BigInt(4200000), method: 'CASH' },
    });

    const inv3 = await prisma.invoice.create({
      data: {
        schoolId: school.id,
        studentId: studentProfiles5A[2].id,
        month: '2026-12',
        amount: BigInt(4200000),
        paidAmount: BigInt(2000000),
        status: 'PARTIAL',
        dueDate: new Date('2026-12-15'),
      },
    });
    await prisma.payment.create({
      data: { invoiceId: inv3.id, amount: BigInt(2000000), method: 'CLICK', externalRef: 'CLICK-DEMO-002' },
    });

    await prisma.invoice.create({
      data: {
        schoolId: school.id,
        studentId: studentProfiles5A[3].id,
        month: '2026-12',
        amount: BigInt(4200000),
        paidAmount: BigInt(0),
        status: 'OVERDUE',
        dueDate: new Date('2026-12-05'),
      },
    });
  }

  const existingExpenses = await prisma.expense.count({ where: { schoolId: school.id } });
  if (existingExpenses === 0) {
    await prisma.expense.createMany({
      data: [
        { schoolId: school.id, category: 'UTILITIES', title: "Elektr va gaz to'lovi (Dekabr)", amount: BigInt(1850000) },
        { schoolId: school.id, category: 'SUPPLIES', title: 'Oshxona mahsulotlari xaridi', amount: BigInt(3400000) },
      ],
    });
  }

  // Phase 2: Admissions CRM
  const existingApps = await prisma.admissionApplication.count({ where: { schoolId: school.id } });
  if (existingApps === 0) {
    await prisma.admissionApplication.createMany({
      data: [
        { schoolId: school.id, appNumber: 'APP-2026-001', childName: 'Salimov Bekzod', targetGrade: 5, parentName: 'Salimov Olim', parentPhone: '+998901230001', stage: 'NEW', notes: "Saytdan kelgan ariza" },
        { schoolId: school.id, appNumber: 'APP-2026-002', childName: 'Tursunova Malika', targetGrade: 1, parentName: 'Tursunova Aziza', parentPhone: '+998901230002', stage: 'INTERVIEW', notes: 'Chorshanba 14:00 suhbat' },
        { schoolId: school.id, appNumber: 'APP-2026-003', childName: 'Qosimov Diyor', targetGrade: 5, parentName: 'Qosimov Rustam', parentPhone: '+998901230003', stage: 'ACCEPTED', notes: 'Shartnoma tayyor' },
      ],
    });
  }

  // Phase 2: HR Staff Profiles & Leave Request
  const staffDefs = [
    { userId: director.id, department: "Ma'muriyat", position: 'Direktor', workStartTime: '08:30', workEndTime: '18:00', baseSalary: BigInt(15000000) },
    { userId: teacher.id, department: 'Aniq fanlar kafedrasi', position: "Matematika o'qituvchisi", workStartTime: '08:30', workEndTime: '17:00', baseSalary: BigInt(8500000) },
    { userId: teacher2.id, department: 'Xorijiy tillar', position: "Ingliz tili o'qituvchisi", workStartTime: '09:00', workEndTime: '17:30', baseSalary: BigInt(8000000) },
  ];
  for (const sd of staffDefs) {
    await prisma.staffProfile.upsert({
      where: { userId: sd.userId },
      update: {},
      create: { schoolId: school.id, ...sd },
    });
  }

  const existingLeaves = await prisma.leaveRequest.count({ where: { staff: { schoolId: school.id } } });
  if (existingLeaves === 0) {
    const tStaff = await prisma.staffProfile.findUnique({ where: { userId: teacher2.id } });
    if (tStaff) {
      await prisma.leaveRequest.create({
        data: {
          staffId: tStaff.id,
          startDate: new Date('2027-01-12'),
          endDate: new Date('2027-01-15'),
          reason: 'Oilaviy sabab',
          status: 'PENDING',
        },
      });
    }
  }

  // Phase 3: LMS Course + Video + PDF + Auto-Graded Quiz
  const existingCourses = await prisma.lmsCourse.count({ where: { schoolId: school.id } });
  if (existingCourses === 0) {
    const course = await prisma.lmsCourse.create({
      data: {
        schoolId: school.id,
        classId: class5A.id,
        subjectId: math.id,
        title: 'Matematika · 5-A (2-chorak)',
        description: "Kasrlar, o'nli kasrlar va tenglamalar bo'yicha video darslar va onlayn testlar.",
      },
    });
    const quizQuestions = [
      { id: 'q1', question: '3/4 + 1/4 nechiga teng?', options: ['1', '1/2', '4/8', '2'], correctIndex: 0 },
      { id: 'q2', question: '12 * 5 = ?', options: ['50', '55', '60', '65'], correctIndex: 2 },
      { id: 'q3', question: 'x + 7 = 15 tenglamadan x ni toping:', options: ['6', '7', '8', '9'], correctIndex: 2 },
    ];
    await prisma.lmsMaterial.createMany({
      data: [
        { courseId: course.id, title: "Kasrlarni qo'shish (Video dars)", type: 'VIDEO', fileUrl: 'https://www.youtube.com/embed/52ZlXsFJULI', sortOrder: 1 },
        { courseId: course.id, title: 'Mavzu konspekti va mashqlar (PDF)', type: 'PDF', content: "Darslik 45–48-betlar: bir xil maxrajli kasrlarni qo'shish va ayirish qoidalari.", sortOrder: 2 },
        { courseId: course.id, title: 'Onlayn nazorat testi (Kasrlar)', type: 'QUIZ', content: JSON.stringify(quizQuestions), sortOrder: 3 },
      ],
    });
  }

  // Phase 3: Turnstile Device, Cards, and Today's Logs (with NOT_IN_CLASS alert for toshpolatov.jahongir)
  const existingDevices = await prisma.turnstileDevice.count({ where: { schoolId: school.id } });
  if (existingDevices === 0) {
    await prisma.turnstileDevice.create({
      data: {
        schoolId: school.id,
        branchId: branch.id,
        name: 'Asosiy kirish — Hikvision',
        vendor: 'HIKVISION',
        ipAddress: '192.168.1.50',
        isOnline: true,
        lastPingAt: new Date(),
      },
    });
  }

  const cardUsers = await prisma.user.findMany({
    where: { schoolId: school.id, login: { in: ['abdullayev.sardor', 'ergasheva.madina', 'hasanov.bobur', 'ismoilova.zarina', 'oquvchi', 'toshpolatov.jahongir', 'ustoz', 'director'] } },
    select: { id: true, login: true },
  });
  for (let i = 0; i < cardUsers.length; i++) {
    const cu = cardUsers[i];
    await prisma.turnstileCard.upsert({
      where: { cardUid: `RFID-${String(1001 + i)}` },
      update: {},
      create: { schoolId: school.id, userId: cu.id, cardUid: `RFID-${String(1001 + i)}`, isActive: true },
    });
  }

  const todayUtc = new Date();
  todayUtc.setUTCHours(0, 0, 0, 0);
  const tomorrowUtc = new Date(todayUtc);
  tomorrowUtc.setUTCDate(tomorrowUtc.getUTCDate() + 1);
  const existingLogsToday = await prisma.turnstileLog.count({
    where: { schoolId: school.id, tappedAt: { gte: todayUtc, lt: tomorrowUtc } },
  });
  if (existingLogsToday === 0) {
    const tapAt = (h: number, m: number) => {
      const d = new Date(todayUtc);
      d.setUTCHours(h, m, 0, 0);
      return d;
    };
    const tapUsers = cardUsers.filter((u) => u.login !== 'hasanov.bobur'); // keep bobur NOT_ENTERED
    for (let i = 0; i < tapUsers.length; i++) {
      const u = tapUsers[i];
      await prisma.turnstileLog.create({
        data: {
          schoolId: school.id,
          userId: u.id,
          direction: 'IN',
          tappedAt: u.login === 'toshpolatov.jahongir' ? tapAt(8, 8) : tapAt(8, 5 + i * 2),
        },
      });
    }
  }

  // Phase 3: Warehouse & Kitchen (684 portions Osh -> Rice needs 75.2 kg vs 60 kg in stock = -15.2 kg shortage!)
  const existingItems = await prisma.warehouseItem.count({ where: { schoolId: school.id } });
  if (existingItems === 0) {
    const guruch = await prisma.warehouseItem.create({ data: { schoolId: school.id, name: 'Guruch', unit: 'kg', balance: 60 } });
    const sabzi = await prisma.warehouseItem.create({ data: { schoolId: school.id, name: 'Sabzi', unit: 'kg', balance: 90 } });
    const gosht = await prisma.warehouseItem.create({ data: { schoolId: school.id, name: "Mol go'shti", unit: 'kg', balance: 40 } });
    const piyoz = await prisma.warehouseItem.create({ data: { schoolId: school.id, name: 'Piyoz', unit: 'kg', balance: 45 } });
    const yog = await prisma.warehouseItem.create({ data: { schoolId: school.id, name: "O'simlik yog'i", unit: 'l', balance: 32 } });
    const sut = await prisma.warehouseItem.create({ data: { schoolId: school.id, name: 'Sut', unit: 'l', balance: 75 } });

    await prisma.stockMovement.createMany({
      data: [
        { itemId: guruch.id, type: 'IN', quantity: 60, reason: "Boshlang'ich kirim", supplier: 'Dehqon bozori', priceUzs: BigInt(960000) },
        { itemId: sabzi.id, type: 'IN', quantity: 90, reason: "Boshlang'ich kirim", supplier: 'Dehqon bozori', priceUzs: BigInt(450000) },
        { itemId: gosht.id, type: 'IN', quantity: 40, reason: "Boshlang'ich kirim", supplier: 'Halol Agro', priceUzs: BigInt(3600000) },
      ],
    });

    await prisma.kitchenMenu.createMany({
      data: [
        {
          schoolId: school.id,
          date: todayUtc,
          mealType: 'BREAKFAST',
          dishName: "Sutli bo'tqa",
          portions: 684,
          ingredients: [
            { itemId: guruch.id, gramsPerPortion: 30 }, // 20.52 kg
            { itemId: sut.id, gramsPerPortion: 100 }, // 68.4 l
          ],
        },
        {
          schoolId: school.id,
          date: todayUtc,
          mealType: 'LUNCH',
          dishName: 'Osh',
          portions: 684,
          ingredients: [
            { itemId: guruch.id, gramsPerPortion: 80 }, // 54.72 kg (Total rice = 75.24 kg vs 60 kg -> -15.2 kg!)
            { itemId: sabzi.id, gramsPerPortion: 60 }, // 41.04 kg
            { itemId: gosht.id, gramsPerPortion: 50 }, // 34.2 kg
            { itemId: piyoz.id, gramsPerPortion: 20 }, // 13.68 kg
            { itemId: yog.id, gramsPerPortion: 15 }, // 10.26 l
          ],
        },
      ],
    });
  }

  // Phase 3: Library & Staff Tasks
  const existingBooks = await prisma.libraryBook.count({ where: { schoolId: school.id } });
  if (existingBooks === 0) {
    const b1 = await prisma.libraryBook.create({ data: { schoolId: school.id, title: "O'tkan kunlar", author: 'Abdulla Qodiriy', isbn: '978-9943-01-001', copies: 10 } });
    await prisma.libraryBook.createMany({
      data: [
        { schoolId: school.id, title: "Shum bola", author: "G'afur G'ulom", isbn: '978-9943-01-002', copies: 8 },
        { schoolId: school.id, title: 'Sariq devni minib', author: "Xudoyberdi To'xtaboyev", isbn: '978-9943-01-003', copies: 12 },
        { schoolId: school.id, title: 'Matematika 5-sinf', author: 'M. Mirahmedov', isbn: '978-9943-01-004', copies: 30 },
      ],
    });
    await prisma.libraryLoan.create({
      data: { bookId: b1.id, studentId: sevaraProfile.id, dueAt: new Date(Date.now() + 10 * 86400000) },
    });
  }

  const existingTasks = await prisma.staffTask.count({ where: { schoolId: school.id } });
  if (existingTasks === 0) {
    await prisma.staffTask.createMany({
      data: [
        { schoolId: school.id, title: '305-xona proyektorini tuzatish', assigneeId: teacher2.id, creatorId: director.id, dueDate: new Date(Date.now() - 86400000), status: 'OVERDUE' },
        { schoolId: school.id, title: 'Oshxona menyusini tasdiqlash', assigneeId: teacher.id, creatorId: director.id, dueDate: new Date(Date.now() + 2 * 86400000), status: 'IN_PROGRESS' },
        { schoolId: school.id, title: "Ta'til jadvalini yig'ish", assigneeId: teacher.id, creatorId: director.id, dueDate: new Date(Date.now() + 4 * 86400000), status: 'IN_PROGRESS' },
        { schoolId: school.id, title: 'Kutubxona hisobotini topshirish', assigneeId: teacher2.id, creatorId: director.id, dueDate: new Date(Date.now() - 2 * 86400000), status: 'DONE' },
      ],
    });
  }

  console.log('Seed completed cleanly! Demo accounts (password: Demo1234!):');
  console.log('  - platform.admin (Platform Super-Admin)');
  console.log('  - director       (Rahbariyat)');
  console.log('  - ustoz          (Ustoz — Alieva Dilnoza)');
  console.log('  - otaona         (Ota-ona — Karimova Nodira)');
  console.log("  - oquvchi        (O'quvchi 5-A — Karimova Sevara)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
