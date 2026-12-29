import type { Locale } from '@maktab/shared';

export interface Dictionary {
  appName: string;
  greeting: string;
  roleNames: {
    super_admin: string;
    teacher: string;
    parent: string;
    student: string;
  };
  nav: {
    dashboard: string;
    journal: string;
    attendance: string;
    homework: string;
    timetable: string;
    autoTimetable: string;
    notes: string;
    kidsMode: string;
    finance: string;
    admissions: string;
    hr: string;
    lms: string;
    turnstile: string;
    kitchenWarehouse: string;
    library: string;
    tasks: string;
    dataEntry: string;
    credentials: string;
    roles: string;
    reports: string;
    audit: string;
    settings: string;
    tgMiniApp: string;
  };
  kpi: {
    students: string;
    classes: string;
    teachers: string;
    attendance30: string;
    avgGrade30: string;
    quality: string;
    otm: string;
  };
  journal: {
    title: string;
    hint: string;
    student: string;
    avg: string;
    absent: string;
    excused: string;
    late: string;
    locked: string;
    saved: string;
  };
  auth: {
    signIn: string;
    signOut: string;
    loginLabel: string;
    passwordLabel: string;
    showPassword: string;
    hidePassword: string;
    forgotPassword: string;
    changePasswordTitle: string;
    newPasswordLabel: string;
    savePassword: string;
    otpTitle: string;
    otpPhoneHint: string;
    otpCodeHint: string;
    sendCode: string;
    verifyAndReset: string;
    demoQuickFill: string;
    enterOfflineDemo: string;
    liveApi: string;
    offlineDemo: string;
  };
  settings: {
    title: string;
    language: string;
    theme: string;
    light: string;
    dark: string;
    system: string;
    roleSwitcher: string;
  };
  common: {
    demoBanner: string;
    todayLessons: string;
    lunch: string;
    points: string;
    stars: string;
    noDebt: string;
    exportCsv: string;
    copy: string;
    copied: string;
    close: string;
  };
}

export const DICTIONARIES: Record<Locale, Dictionary> = {
  'uz-Latn': {
    appName: 'MaktabOS',
    greeting: 'Assalomu alaykum',
    roleNames: {
      super_admin: 'Rahbariyat',
      teacher: 'Ustoz',
      parent: 'Ota-ona',
      student: "O'quvchi",
    },
    nav: {
      dashboard: 'Bosh sahifa',
      journal: 'Sinf jurnali',
      attendance: 'Davomat',
      homework: 'Uyga vazifa',
      timetable: 'Dars jadvali',
      autoTimetable: 'Avto-jadval (OR-Tools)',
      notes: 'Izohlar va ball',
      kidsMode: 'Bola ekrani (0–4)',
      finance: 'Moliya',
      admissions: 'Qabul CRM',
      hr: 'Kadrlar (HR)',
      lms: 'LMS va Testlar',
      turnstile: 'Turniket',
      kitchenWarehouse: 'Oshxona va Ombor',
      library: 'Kutubxona',
      tasks: 'Xodim vazifalari',
      dataEntry: "Ma'lumot kiritish",
      credentials: 'Login va parol',
      roles: 'Rollar va huquqlar',
      reports: 'Tabel va Hisobot',
      audit: 'Amallar tarixi',
      settings: 'Sozlamalar',
      tgMiniApp: 'Telegram Mini App',
    },
    kpi: {
      students: "O'quvchilar",
      classes: 'Sinflar',
      teachers: "O'qituvchilar",
      attendance30: 'Davomat (30 kun)',
      avgGrade30: "O'rtacha baho",
      quality: 'Bilim sifati',
      otm: "O'zlashtirish (O'TM)",
    },
    journal: {
      title: 'Sinf jurnali',
      hint: "Katakni bosing va yozing: 5, 4, 3, 2 baho; N sababsiz; S sababli; K kechikdi; Backspace o'chiradi; strelkalar suradi.",
      student: "O'quvchi",
      avg: "O'rt.",
      absent: 'nb',
      excused: 'sb',
      late: 'k',
      locked: 'Qulflangan (00:00)',
      saved: 'Saqlandi',
    },
    auth: {
      signIn: 'Kirish',
      signOut: 'Chiqish',
      loginLabel: 'Login',
      passwordLabel: 'Parol',
      showPassword: "Parolni ko'rsatish",
      hidePassword: 'Parolni yashirish',
      forgotPassword: 'Parolni unutdingizmi?',
      changePasswordTitle: "Yangi parol o'rnating",
      newPasswordLabel: 'Yangi parol (kamida 8 belgi)',
      savePassword: 'Saqlash va davom etish',
      otpTitle: 'SMS orqali parolni tiklash',
      otpPhoneHint: 'Akkauntga biriktirilgan telefon raqamini kiriting.',
      otpCodeHint: 'Telefoningizga yuborilgan 6 xonali kodni kiriting.',
      sendCode: 'SMS kod yuborish',
      verifyAndReset: 'Tasdiqlash va yangilash',
      demoQuickFill: "Demo hisobni tez to'ldirish",
      enterOfflineDemo: 'Oflayn Demo rejimda ochish',
      liveApi: 'Live API',
      offlineDemo: 'Offline Demo',
    },
    settings: {
      title: 'Sozlamalar',
      language: 'Til',
      theme: 'Mavzu',
      light: "Yorug'",
      dark: 'Tungi',
      system: 'Tizim',
      roleSwitcher: 'Rolni almashtirish (Demo)',
    },
    common: {
      demoBanner: 'Multi-tenant SaaS: novator.maktabos.uz',
      todayLessons: 'Bugungi darslar',
      lunch: 'Tushlik',
      points: 'ball',
      stars: 'yulduz',
      noDebt: "Qarzdorlik yo'q",
      exportCsv: 'Excel (CSV) yuklab olish',
      copy: 'Nusxa olish',
      copied: 'Nusxalandi',
      close: 'Yopish',
    },
  },
  'uz-Cyrl': {
    appName: 'MaktabOS',
    greeting: 'Ассалому алайкум',
    roleNames: {
      super_admin: 'Раҳбарият',
      teacher: 'Устоз',
      parent: 'Ота-она',
      student: 'Ўқувчи',
    },
    nav: {
      dashboard: 'Бош саҳифа',
      journal: 'Синф журнали',
      attendance: 'Давомат',
      homework: 'Уйга вазифа',
      timetable: 'Дарс жадвали',
      autoTimetable: 'Авто-жадвал (OR-Tools)',
      notes: 'Изоҳлар ва балл',
      kidsMode: 'Бола экрани (0–4)',
      finance: 'Молия',
      admissions: 'Қабул CRM',
      hr: 'Кадрлар (HR)',
      lms: 'LMS ва Тестлар',
      turnstile: 'Турникет',
      kitchenWarehouse: 'Ошхона ва Омбор',
      library: 'Кутубхона',
      tasks: 'Ходим вазифалари',
      dataEntry: 'Маълумот киритиш',
      credentials: 'Логин ва парол',
      roles: 'Роллар ва ҳуқуқлар',
      reports: 'Табел ва Ҳисобот',
      audit: 'Амаллар тарихи',
      settings: 'Созламалар',
      tgMiniApp: 'Telegram Mini App',
    },
    kpi: {
      students: 'Ўқувчилар',
      classes: 'Синфлар',
      teachers: 'Ўқитувчилар',
      attendance30: 'Давомат (30 кун)',
      avgGrade30: 'Ўртача баҳо',
      quality: 'Билим сифати',
      otm: 'Ўзлаштириш (ЎТМ)',
    },
    journal: {
      title: 'Синф журнали',
      hint: 'Катакни босинг ва ёзинг: 5, 4, 3, 2 баҳо; Н сабабсиз; С сабабли; К кечикди; Backspace ўчиради; стрелкалар суради.',
      student: 'Ўқувчи',
      avg: 'Ўрт.',
      absent: 'нб',
      excused: 'сб',
      late: 'к',
      locked: 'Қулфланган (00:00)',
      saved: 'Сақланди',
    },
    auth: {
      signIn: 'Кириш',
      signOut: 'Чиқиш',
      loginLabel: 'Логин',
      passwordLabel: 'Парол',
      showPassword: 'Паролни кўрсатиш',
      hidePassword: 'Паролни яшириш',
      forgotPassword: 'Паролни унутдингизми?',
      changePasswordTitle: 'Янги парол ўрнатинг',
      newPasswordLabel: 'Янги парол (камида 8 белги)',
      savePassword: 'Сақлаш ва давом этиш',
      otpTitle: 'SMS орқали паролни тиклаш',
      otpPhoneHint: 'Аккаунтга бириктирилган телефон рақамини киритинг.',
      otpCodeHint: 'Телефонингизга юборилган 6 хонали кодни киритинг.',
      sendCode: 'SMS код юбориш',
      verifyAndReset: 'Тасдиқлаш ва янгилаш',
      demoQuickFill: 'Демо ҳисобни тез тўлдириш',
      enterOfflineDemo: 'Офлайн Демо режимда очиш',
      liveApi: 'Live API',
      offlineDemo: 'Offline Demo',
    },
    settings: {
      title: 'Созламалар',
      language: 'Тил',
      theme: 'Мавзу',
      light: 'Ёруғ',
      dark: 'Тунги',
      system: 'Тизим',
      roleSwitcher: 'Ролни алмаштириш (Демо)',
    },
    common: {
      demoBanner: 'Multi-tenant SaaS: novator.maktabos.uz',
      todayLessons: 'Бугунги дарслар',
      lunch: 'Тушлик',
      points: 'балл',
      stars: 'юлдуз',
      noDebt: 'Қарздорлик йўқ',
      exportCsv: 'Excel (CSV) юклаб олиш',
      copy: 'Нусха олиш',
      copied: 'Нусхаланди',
      close: 'Ёпиш',
    },
  },
  ru: {
    appName: 'MaktabOS',
    greeting: 'Добро пожаловать',
    roleNames: {
      super_admin: 'Руководство',
      teacher: 'Учитель',
      parent: 'Родитель',
      student: 'Ученик',
    },
    nav: {
      dashboard: 'Главная',
      journal: 'Классный журнал',
      attendance: 'Посещаемость',
      homework: 'Домашние задания',
      timetable: 'Расписание',
      autoTimetable: 'Авто-расписание (OR-Tools)',
      notes: 'Заметки и баллы',
      kidsMode: 'Экран ребёнка (0–4)',
      finance: 'Финансы',
      admissions: 'Приём CRM',
      hr: 'Кадры (HR)',
      lms: 'LMS и Тесты',
      turnstile: 'Турникет',
      kitchenWarehouse: 'Столовая и Склад',
      library: 'Библиотека',
      tasks: 'Задачи персонала',
      dataEntry: 'Ввод данных',
      credentials: 'Логины и пароли',
      roles: 'Роли и права',
      reports: 'Табель и отчёты',
      audit: 'Журнал аудита',
      settings: 'Настройки',
      tgMiniApp: 'Telegram Mini App',
    },
    kpi: {
      students: 'Ученики',
      classes: 'Классы',
      teachers: 'Учителя',
      attendance30: 'Посещаемость (30 дн.)',
      avgGrade30: 'Средний балл',
      quality: 'Качество знаний',
      otm: 'Успеваемость (ЎТМ)',
    },
    journal: {
      title: 'Классный журнал',
      hint: 'Нажмите ячейку: 5, 4, 3, 2 оценка; N отсутствие; S уваж.; K опоздание; Backspace удалить; стрелки навигация.',
      student: 'Ученик',
      avg: 'Ср.',
      absent: 'нб',
      excused: 'ув',
      late: 'оп',
      locked: 'Закрыто (00:00)',
      saved: 'Сохранено',
    },
    auth: {
      signIn: 'Войти',
      signOut: 'Выйти',
      loginLabel: 'Логин',
      passwordLabel: 'Пароль',
      showPassword: 'Показать пароль',
      hidePassword: 'Скрыть пароль',
      forgotPassword: 'Забыли пароль?',
      changePasswordTitle: 'Установите новый пароль',
      newPasswordLabel: 'Новый пароль (мин. 8 символов)',
      savePassword: 'Сохранить и продолжить',
      otpTitle: 'Восстановление по SMS',
      otpPhoneHint: 'Введите номер телефона, привязанный к аккаунту.',
      otpCodeHint: 'Введите 6-значный код из SMS.',
      sendCode: 'Отправить код',
      verifyAndReset: 'Подтвердить и обновить',
      demoQuickFill: 'Быстрый выбор демо-аккаунта',
      enterOfflineDemo: 'Открыть офлайн демо',
      liveApi: 'Live API',
      offlineDemo: 'Offline Demo',
    },
    settings: {
      title: 'Настройки',
      language: 'Язык',
      theme: 'Тема',
      light: 'Светлая',
      dark: 'Тёмная',
      system: 'Системная',
      roleSwitcher: 'Переключить роль (Демо)',
    },
    common: {
      demoBanner: 'Multi-tenant SaaS: novator.maktabos.uz',
      todayLessons: 'Уроки сегодня',
      lunch: 'Обед',
      points: 'баллов',
      stars: 'звёзд',
      noDebt: 'Задолженности нет',
      exportCsv: 'Скачать Excel (CSV)',
      copy: 'Копировать',
      copied: 'Скопировано',
      close: 'Закрыть',
    },
  },
  en: {
    appName: 'MaktabOS',
    greeting: 'Welcome',
    roleNames: {
      super_admin: 'Management',
      teacher: 'Teacher',
      parent: 'Parent',
      student: 'Student',
    },
    nav: {
      dashboard: 'Dashboard',
      journal: 'Class Register',
      attendance: 'Attendance',
      homework: 'Homework',
      timetable: 'Timetable',
      autoTimetable: 'Auto-Timetable',
      notes: 'Notes & Points',
      kidsMode: 'Kids Mode (0–4)',
      finance: 'Finance',
      admissions: 'Admissions CRM',
      hr: 'HR & Payroll',
      lms: 'LMS & Quizzes',
      turnstile: 'Turnstile',
      kitchenWarehouse: 'Kitchen & Stock',
      library: 'Library',
      tasks: 'Staff Tasks',
      dataEntry: 'Data Entry',
      credentials: 'Logins & Passwords',
      roles: 'Roles & Permissions',
      reports: 'Report Cards',
      audit: 'Audit Log',
      settings: 'Settings',
      tgMiniApp: 'Telegram Mini App',
    },
    kpi: {
      students: 'Students',
      classes: 'Classes',
      teachers: 'Teachers',
      attendance30: 'Attendance (30d)',
      avgGrade30: 'Avg Grade',
      quality: 'Knowledge Quality',
      otm: 'Mastery (OTM)',
    },
    journal: {
      title: 'Class Register',
      hint: 'Click a cell and type: 5, 4, 3, 2 grade; N absent; S excused; K late; Backspace clears; arrows navigate.',
      student: 'Student',
      avg: 'Avg',
      absent: 'abs',
      excused: 'exc',
      late: 'late',
      locked: 'Locked (00:00)',
      saved: 'Saved',
    },
    auth: {
      signIn: 'Sign in',
      signOut: 'Sign out',
      loginLabel: 'Login',
      passwordLabel: 'Password',
      showPassword: 'Show password',
      hidePassword: 'Hide password',
      forgotPassword: 'Forgot password?',
      changePasswordTitle: 'Set a new password',
      newPasswordLabel: 'New password (min 8 chars)',
      savePassword: 'Save & Continue',
      otpTitle: 'Reset password via SMS',
      otpPhoneHint: 'Enter the phone number linked to your account.',
      otpCodeHint: 'Enter the 6-digit code sent to your phone.',
      sendCode: 'Send SMS code',
      verifyAndReset: 'Verify & Reset',
      demoQuickFill: 'Quick-fill demo account',
      enterOfflineDemo: 'Continue in Offline Demo',
      liveApi: 'Live API',
      offlineDemo: 'Offline Demo',
    },
    settings: {
      title: 'Settings',
      language: 'Language',
      theme: 'Theme',
      light: 'Light',
      dark: 'Dark',
      system: 'System',
      roleSwitcher: 'Switch Role (Demo)',
    },
    common: {
      demoBanner: 'Multi-tenant SaaS: novator.maktabos.uz',
      todayLessons: "Today's Lessons",
      lunch: 'Lunch',
      points: 'pts',
      stars: 'stars',
      noDebt: 'No balance due',
      exportCsv: 'Download Excel (CSV)',
      copy: 'Copy',
      copied: 'Copied',
      close: 'Close',
    },
  },
};
