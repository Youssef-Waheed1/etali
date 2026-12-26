export type ErrorCode =
  | 'AUTH_REQUIRED'
  | 'NO_ACCESS'
  | 'DEVICE_LIMIT'
  | 'SESSION_REVOKED'
  | 'ACCOUNT_SUSPENDED'
  | 'PASSWORD_CHANGE_REQUIRED'
  | 'PAYMENT_DUPLICATE'
  | 'PAYMENT_PENDING_EXISTS'
  | 'INVALID_INPUT'
  | 'NOT_FOUND'
  | 'INTERNAL';

export const ERROR_STATUS: Record<ErrorCode, number> = {
  AUTH_REQUIRED: 401,
  NO_ACCESS: 402,
  DEVICE_LIMIT: 409,
  SESSION_REVOKED: 401,
  ACCOUNT_SUSPENDED: 403,
  PASSWORD_CHANGE_REQUIRED: 403,
  PAYMENT_DUPLICATE: 409,
  PAYMENT_PENDING_EXISTS: 409,
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  INTERNAL: 500,
};

export const ERROR_MESSAGES_AR: Record<ErrorCode, string> = {
  AUTH_REQUIRED: 'لازم تسجل الدخول الأول.',
  NO_ACCESS: 'الدرس ده للمشتركين. اشترك عشان تفتح الكورس.',
  DEVICE_LIMIT: 'وصلت الحد المسموح من الأجهزة. اقفل جهاز من القائمة وجرب تاني.',
  SESSION_REVOKED: 'الجلسة دي اتقفلت. سجل الدخول تاني.',
  ACCOUNT_SUSPENDED: 'الحساب ده موقوف. كلم الدعم.',
  PASSWORD_CHANGE_REQUIRED: 'لازم تغير الباسورد المؤقت الأول.',
  PAYMENT_DUPLICATE: 'رقم التحويل ده مستخدم قبل كده.',
  PAYMENT_PENDING_EXISTS: 'عندك طلب دفع معلق بالفعل.',
  INVALID_INPUT: 'البيانات اللي بعتها ناقصة أو غلط.',
  NOT_FOUND: 'الحاجة دي مش موجودة.',
  INTERNAL: 'حصل خطأ عندنا. جرب تاني.',
};

export type ApiOk<T> = { ok: true; data: T };
export type ApiErr = { ok: false; error: { code: ErrorCode; message_ar?: string } & Record<string, unknown> };
export type ApiResult<T> = ApiOk<T> | ApiErr;

export type MediaKind = 'lesson_video' | 'phrase_audio' | 'card_audio' | 'card_image' | 'quiz_audio';

export interface DeviceInfo {
  id: string;
  label: string;
  slot: number;
  last_seen_at: string;
  is_current?: boolean;
}

export interface MeResponse {
  profile: { id: string; name: string; phone: string | null; role: string; must_change_password: boolean };
  subscription: { active: boolean; ends_at: string | null; plan_id: string | null };
  last_payment: {
    id: string;
    plan_id: string;
    code: string;
    status: 'pending' | 'confirmed' | 'rejected';
    amount_piastres: number;
    currency: string;
    created_at: string;
  } | null;
  devices_count: number;
  max_devices: number;
  free_lessons_enabled: boolean;
}

export interface SignedItem {
  kind: MediaKind;
  id: string;
  url: string;
  expires_at: string;
}

export interface SignedMediaResponse {
  lesson_id: string;
  poster_url: string | null;
  items: SignedItem[];
  missing: { kind: MediaKind; id: string }[];
}

export interface QuizSubmitResponse {
  score: number;
  total: number;
  best_score: number;
  best_total: number;
  results: { question_id: string; correct: boolean; explanation_ar: string }[];
}

export interface PaymentInstructions {
  instapay_handle: string;
  instapay_name: string;
  whatsapp_support: string;
}

export interface PlanInfo {
  id: string;
  name_ar: string;
  months: number;
  price_piastres: number;
  currency: string;
}

export interface PaymentClaimResponse {
  payment: {
    id: string;
    code: string;
    amount_piastres: number;
    currency: string;
    plan_id: string;
    created_at: string;
    existing: boolean;
  };
  instructions: PaymentInstructions;
  plan_name_ar: string;
}
