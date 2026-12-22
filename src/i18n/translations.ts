import type { DashboardView } from '../types/ortho';

export type Language = 'en' | 'ar';

export interface ViewTranslation {
  nav: string;
  title: string;
  subtitle: string;
}

export const TRANSLATIONS: Record<
  Language,
  {
    brand: string;
    brandTag: string;
    groups: {
      clinical: string;
      workflows: string;
      intelligence: string;
      governance: string;
    };
    views: Record<DashboardView, ViewTranslation>;
    topbar: {
      searchPlaceholder: string;
      searchEmpty: string;
      notifications: string;
      markAllRead: string;
      noNotifications: string;
      allTypes: string;
      refresh: string;
      updating: string;
      lastUpdated: string;
      connected: string;
      offline: string;
      lightMode: string;
      darkMode: string;
      profile: string;
      profileRole: string;
      profileNote: string;
      openSettings: string;
      toggleSidebar: string;
      closeMenu: string;
    };
    common: {
      syntheticBanner: string;
      footerLeft: string;
      footerRight: string;
      save: string;
      cancel: string;
      reset: string;
      delete: string;
      edit: string;
      close: string;
      print: string;
      copy: string;
      copied: string;
      exportCsv: string;
      exportJson: string;
      all: string;
      search: string;
      loading: string;
      retry: string;
      noRecords: string;
      localDemoLabel: string;
      viewDetails: string;
      openExternal: string;
      back: string;
    };
  }
> = {
  en: {
    brand: 'OrthoClinic AI',
    brandTag: 'Orthopedic Clinical Intelligence',
    groups: {
      clinical: 'Clinical Core',
      workflows: 'Care Workflows',
      intelligence: 'Decision Support',
      governance: 'Data & Governance',
    },
    views: {
      overview: {
        nav: 'Clinical Overview',
        title: 'Clinical Overview',
        subtitle: 'Unified orthopedic command center with live case analytics, red-flag queue, and clinical operations summary.',
      },
      patients: {
        nav: 'Patient Management',
        title: 'Patient Management',
        subtitle: 'Structured synthetic patient profiles, clinical timelines, linked SOAP drafts, medications, and QR check-in codes.',
      },
      reports: {
        nav: 'Clinical Reports',
        title: 'Clinical Reports (SOAP)',
        subtitle: 'AI-assisted SOAP report workspace with bilingual patient drafts (HOLD), versioned edits, print/PDF, and demo sign-off.',
      },
      prescriptions: {
        nav: 'Prescriptions',
        title: 'Prescription Editor & A4 Print',
        subtitle: 'Egyptian private-practice bilingual prescription generator with inline editing, EN/AR/Bilingual RTL switch, Ramadan timing view, and clinician sign-off.',
      },
      favourites: {
        nav: 'Medication Favourites',
        title: 'Medication Favourites / My Prescribing Library',
        subtitle: 'Ailment-based INN generic prescribing library with 22-field safety metadata, verified-only Egyptian brand status, and custom templates.',
      },
      consultation: {
        nav: 'AI Consultation',
        title: 'AI Clinical Consultation',
        subtitle: 'Structured orthopedic decision-support workspace separating supplied facts, missing data, inference, and verified evidence.',
      },
      intake: {
        nav: 'Patient Intake',
        title: 'Patient Intake & Templates',
        subtitle: 'Google Form entry points and interactive history-taking checklists ordered across the 5 orthopedic disease tracks.',
      },
      scheduling: {
        nav: 'Appointments',
        title: 'Appointment Scheduling',
        subtitle: 'Day, week, and month clinical calendar with conflict checks, open-slot suggestions, QR pass, and WhatsApp handoff.',
      },
      followups: {
        nav: 'Follow-ups',
        title: 'Follow-up Management',
        subtitle: 'Track scheduled reviews, highlight overdue patients, monitor completion rates, and coordinate next visits.',
      },
      guidelines: {
        nav: 'Clinical Guidelines',
        title: 'Clinical Guidelines & Evidence',
        subtitle: 'Live clinical pathways, evidence register (E01–E30), and source audit table with transparent limitations.',
      },
      prompts: {
        nav: 'Prompts & Justification',
        title: 'Prompts, Scoring & Justification',
        subtitle: 'All 20 archived Phase 1 prompts, verified 96/100 scoring rubric, reconciliation audit, safety assertions, and linked evidence.',
      },
      analytics: {
        nav: 'Analytics & Reports',
        title: 'Analytics & Reports',
        subtitle: 'Derived platform metrics, risk distributions, operational trends, and downloadable CSV/JSON summaries.',
      },
      library: {
        nav: 'Project Data Library',
        title: 'Project Data Library',
        subtitle: 'Searchable live Google Sheets registers, case traceability, prompt library evaluation, and Phase 1 assessment.',
      },
      staff: {
        nav: 'Staff & Permissions',
        title: 'Staff, Permissions & Audit Log',
        subtitle: 'Role-based access matrix (Physician, Receptionist, Admin), demo session role switcher, and live local audit trail.',
      },
      settings: {
        nav: 'Admin & Settings',
        title: 'Administration & Settings',
        subtitle: 'Preferences, live integration diagnostics, security boundaries, tool justification, and Egyptian Law 151/2020 statement.',
      },
    },
    topbar: {
      searchPlaceholder: 'Search patients, reports, guidelines, prompts…',
      searchEmpty: 'No matching patients, SOAP reports, guidelines, or records.',
      notifications: 'Notifications',
      markAllRead: 'Mark all read',
      noNotifications: 'No alerts match the selected filter.',
      allTypes: 'All',
      refresh: 'Refresh data',
      updating: 'Updating…',
      lastUpdated: 'Last synced',
      connected: 'Sheets Connected',
      offline: 'Offline',
      lightMode: 'Light',
      darkMode: 'Dark',
      profile: 'Academic Reviewer',
      profileRole: 'Shareable Demo Session',
      profileNote: 'No login is active on this prototype link. Real clinician RBAC requires an authenticated backend.',
      openSettings: 'Administration & Settings',
      toggleSidebar: 'Toggle sidebar',
      closeMenu: 'Close navigation menu',
    },
    common: {
      syntheticBanner: 'Synthetic demonstration prototype — no real patient data may be entered. Clinician review is mandatory.',
      footerLeft: 'OrthoClinic AI · Academic Demonstration Prototype',
      footerRight: 'Doctor verification required · No autonomous diagnosis or prescribing',
      save: 'Save',
      cancel: 'Cancel',
      reset: 'Reset',
      delete: 'Delete',
      edit: 'Edit',
      close: 'Close',
      print: 'Print / PDF',
      copy: 'Copy',
      copied: 'Copied',
      exportCsv: 'Export CSV',
      exportJson: 'Export JSON',
      all: 'All',
      search: 'Search',
      loading: 'Loading…',
      retry: 'Try again',
      noRecords: 'No matching records found.',
      localDemoLabel: 'Saved locally in this browser (prototype demo state)',
      viewDetails: 'View details',
      openExternal: 'Open',
      back: 'Back',
    },
  },
  ar: {
    brand: 'أورثو كلينيك AI',
    brandTag: 'منصة الذكاء السريري لجراحة العظام',
    groups: {
      clinical: 'النواة السريرية',
      workflows: 'مسارات الرعاية',
      intelligence: 'دعم القرار',
      governance: 'البيانات والحوكمة',
    },
    views: {
      overview: {
        nav: 'النظرة السريرية',
        title: 'النظرة السريرية الشاملة',
        subtitle: 'مركز قيادة موحّد لتحليلات حالات العظام المباشرة، قائمة العلامات الحمراء، وملخص العمليات السريرية.',
      },
      patients: {
        nav: 'إدارة المرضى',
        title: 'إدارة المرضى',
        subtitle: 'ملفات مرضى تجريبية منظمة، جدول زمني سريري، تقارير SOAP المرتبطة، جداول الأدوية، ورموز QR.',
      },
      reports: {
        nav: 'التقارير السريرية',
        title: 'التقارير السريرية (SOAP)',
        subtitle: 'مساحة تقارير SOAP بمساعدة الذكاء الاصطناعي مع نسخ ثنائية اللغة (موقوفة)، سجل تعديلات، طباعة PDF، ومراجعة تجريبية.',
      },
      prescriptions: {
        nav: 'الروشتات الطبية',
        title: 'محرر الروشتات الطبية والطباعة A4',
        subtitle: 'إنشاء روشتة مصرية احترافية بالعربية أو الإنجليزية أو ثنائية اللغة مع تعديل سريع، وضع رمضان، وموافقة الطبيب قبل الطباعة.',
      },
      favourites: {
        nav: 'مفضلات الأدوية',
        title: 'مفضلات الأدوية / مكتبة الوصف الخاصة بي',
        subtitle: 'مكتبة أدوية منظمة حسب الشكاوى الطبية بالأسماء العلمية (INN) وحالة الأسماء التجارية المصرية غير الموثّقة دون اختلاق.',
      },
      consultation: {
        nav: 'الاستشارة بالذكاء الاصطناعي',
        title: 'الاستشارة السريرية بالذكاء الاصطناعي',
        subtitle: 'تحليل سريري منظم يفصل بين المعلومات المقدمة، البيانات الناقصة، الاستدلال، والأدلة الموثقة.',
      },
      intake: {
        nav: 'تسجيل المرضى والنماذج',
        title: 'تسجيل المرضى ونماذج التاريخ المرضي',
        subtitle: 'روابط نماذج Google وقوائم فحص التاريخ المرضي التفاعلية للمسارات العظمية الخمسة.',
      },
      scheduling: {
        nav: 'المواعيد',
        title: 'جدولة المواعيد',
        subtitle: 'تقويم يومي وأسبوعي وشهري مع كشف التعارضات، اقتراح أوقات متاحة، رمز QR، وتحضير رابط واتساب.',
      },
      followups: {
        nav: 'المتابعات',
        title: 'إدارة المتابعات',
        subtitle: 'متابعة المراجعات المجدولة، إبراز الحالات المتأخرة، نسب الإنجاز، وجدولة الزيارات القادمة.',
      },
      guidelines: {
        nav: 'الأدلة الإرشادية',
        title: 'الأدلة الإرشادية السريرية',
        subtitle: 'المسارات السريرية المباشرة، سجل الأدلة (E01–E30)، وتدقيق المصادر مع عرض القيود بشفافية.',
      },
      prompts: {
        nav: 'الأوامر والتبرير',
        title: 'الأوامر والتقييم والتبرير العلمي',
        subtitle: 'جميع أوامر المرحلة الأولى (20 أمرًا)، معيار التقييم الموثق 96/100، تسوية الدرجات، شروط الأمان، والأدلة المرتبطة.',
      },
      analytics: {
        nav: 'التحليلات والتقارير',
        title: 'التحليلات والتقارير',
        subtitle: 'مؤشرات مشتقة مباشرة من بيانات المنصة وتوزيعات المخاطر وإمكانية تصدير CSV وJSON.',
      },
      library: {
        nav: 'مكتبة بيانات المشروع',
        title: 'مكتبة بيانات المشروع',
        subtitle: 'سجلات Google Sheets المباشرة مع البحث والترتيب، تتبع الحالات، مكتبة الأوامر، وتقييم المرحلة الأولى.',
      },
      staff: {
        nav: 'الطاقم والصلاحيات',
        title: 'الطاقم والصلاحيات وسجل التدقيق',
        subtitle: 'مصفوفة الصلاحيات (طبيب، استقبال، إدارة)، تبديل الدور التجريبي، وسجل التدقيق المحلي للعمليات.',
      },
      settings: {
        nav: 'الإدارة والإعدادات',
        title: 'الإدارة والإعدادات',
        subtitle: 'التفضيلات، حالة التكاملات المباشرة، حدود الأمان، تبرير الأدوات، وبيان القانون المصري 151/2020.',
      },
    },
    topbar: {
      searchPlaceholder: 'ابحث عن مريض أو تقرير أو دليل أو أمر…',
      searchEmpty: 'لا توجد نتائج مطابقة في المرضى أو التقارير أو الأدلة.',
      notifications: 'الإشعارات',
      markAllRead: 'تعيين الكل كمقروء',
      noNotifications: 'لا توجد تنبيهات مطابقة للتصفية الحالية.',
      allTypes: 'الكل',
      refresh: 'تحديث البيانات',
      updating: 'جارٍ التحديث…',
      lastUpdated: 'آخر مزامنة',
      connected: 'متصل بالبيانات',
      offline: 'غير متصل',
      lightMode: 'فاتح',
      darkMode: 'داكن',
      profile: 'مراجع أكاديمي',
      profileRole: 'جلسة عرض تجريبية مشارَكة',
      profileNote: 'لا يوجد تسجيل دخول فعّال على هذا الرابط. الصلاحيات الفعلية (RBAC) تتطلب خادم مصادقة حقيقي.',
      openSettings: 'الإدارة والإعدادات',
      toggleSidebar: 'تبديل القائمة الجانبية',
      closeMenu: 'إغلاق القائمة',
    },
    common: {
      syntheticBanner: 'نموذج عرض تجريبي ببيانات اصطناعية — يُمنع إدخال بيانات مرضى حقيقية. مراجعة الطبيب إلزامية.',
      footerLeft: 'أورثو كلينيك AI · نموذج أكاديمي تجريبي',
      footerRight: 'يتطلب تحقق الطبيب · لا يوجد تشخيص أو وصف دواء تلقائي',
      save: 'حفظ',
      cancel: 'إلغاء',
      reset: 'إعادة ضبط',
      delete: 'حذف',
      edit: 'تعديل',
      close: 'إغلاق',
      print: 'طباعة / PDF',
      copy: 'نسخ',
      copied: 'تم النسخ',
      exportCsv: 'تصدير CSV',
      exportJson: 'تصدير JSON',
      all: 'الكل',
      search: 'بحث',
      loading: 'جارٍ التحميل…',
      retry: 'إعادة المحاولة',
      noRecords: 'لا توجد سجلات مطابقة.',
      localDemoLabel: 'محفوظ محليًا في هذا المتصفح (حالة عرض تجريبي)',
      viewDetails: 'عرض التفاصيل',
      openExternal: 'فتح',
      back: 'رجوع',
    },
  },
};
