export type Language = 'en' | 'ur';

export type TaskCategory = 'citywide' | 'university' | 'overseas';

export type TaskStatus =
  | 'draft'
  | 'open'
  | 'offers_received'
  | 'negotiating'
  | 'helper_selected'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'payment_released'
  | 'closed'
  | 'cancelled'
  | 'disputed'
  | 'refunded';

export type VerificationLevel = 'unverified' | 'basic' | 'student_verified' | 'cnic_verified';

export type PaymentGatewayId =
  | 'jazzcash'
  | 'easypaisa'
  | 'bank_transfer'
  | 'card'
  | 'international_card';

export type AppScreen =
  | 'splash'
  | 'onboarding'
  | 'auth'
  | 'home'
  | 'category_citywide'
  | 'category_university'
  | 'category_overseas'
  | 'explore'
  | 'offers'
  | 'my_tasks'
  | 'messages'
  | 'earnings'
  | 'verification'
  | 'profile'
  | 'safety'
  | 'settings'
  | 'privacy'
  | 'admin';

export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  DISPLAY_NAME_MAX: 80,
  BIO_MAX: 500,
  TITLE_MIN: 4,
  TITLE_MAX: 140,
  DESCRIPTION_MIN: 8,
  DESCRIPTION_MAX: 1500,
  INSTRUCTIONS_MAX: 600,
  MESSAGE_MAX: 1000,
  OFFER_MESSAGE_MAX: 500,
  REVIEW_COMMENT_MAX: 600,
  REPORT_REASON_MAX: 140,
  REPORT_DETAILS_MAX: 1000,
  PRIVATE_ADDRESS_MAX: 240,
  MIN_OFFER_PKR: 50,
  MAX_AMOUNT_PKR: 500000,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  bio?: string;
  city: string;
  area: string;
  role: 'user' | 'admin';
  accountMode?: 'both' | 'requester' | 'helper' | 'overseas';
  verificationLevel: VerificationLevel;
  universityId?: string;
  universityName?: string;
  department?: string;
  ratingAvg?: number;
  ratingCount?: number;
  completedTasksCount?: number;
  helperAvailable?: boolean;
  workingRadiusKm?: number;
  lat?: number;
  lng?: number;
  suspended?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone?: string;
  phoneVerified: boolean;
  cnicStatus: 'none' | 'pending' | 'verified' | 'rejected';
  cnicMasked?: string;
  universityEmail?: string;
  studentIdNumber?: string;
  savedPaymentMethod?: PaymentGatewayId;
  paymentAccountLabel?: string;
  updatedAt?: unknown;
}

export interface FamilyProfile {
  id: string;
  ownerUid: string;
  memberName: string;
  relationship: string;
  area: string;
  privateAddress: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  mobilityNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface University {
  id: string;
  name: string;
  shortName: string;
  domain: string;
  campusArea: string;
  lat: number;
  lng: number;
  radiusKm: number;
  departments?: string[];
  gates?: string[];
  active: boolean;
  createdAt?: unknown;
}

export interface TaskItem {
  id: string;
  requesterUid: string;
  requesterName: string;
  requesterVerified?: boolean;
  category: TaskCategory;
  subCategory: string;
  title: string;
  description: string;
  status: TaskStatus;
  pricingMode: 'fixed' | 'open_to_offers';
  proposedAmountPkr: number;
  agreedAmountPkr?: number;
  platformFeePkr?: number;
  urgency: 'flexible' | 'today' | 'urgent';
  scheduledDate?: string;
  scheduledTime?: string;
  estimatedDurationMin?: number;
  pickupArea: string;
  pickupLat?: number;
  pickupLng?: number;
  dropoffArea: string;
  dropoffLat?: number;
  dropoffLng?: number;
  distanceKm?: number;
  universityId?: string;
  universityName?: string;
  department?: string;
  campusGate?: string;
  specialInstructions?: string;
  selectedHelperUid?: string;
  selectedHelperName?: string;
  selectedOfferId?: string;
  visitOtp?: string;
  checkInAt?: string;
  checkOutAt?: string;
  visitSummary?: string;
  paymentMethod?: string;
  paymentStatus?: 'unpaid' | 'sandbox_authorized' | 'sandbox_released' | 'refunded' | 'disputed';
  medicalDisclaimerAck?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TaskPrivateDetails {
  taskId: string;
  requesterUid: string;
  exactPickupAddress?: string;
  exactDropoffAddress?: string;
  familyMemberName?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  updatedAt?: unknown;
}

export interface TaskOffer {
  id: string;
  taskId: string;
  requesterUid?: string;
  taskTitle?: string;
  taskCategory?: TaskCategory;
  taskPickupArea?: string;
  taskDropoffArea?: string;
  helperUid: string;
  helperName: string;
  helperPhotoURL?: string;
  helperRating?: number;
  helperVerified?: boolean;
  amountPkr: number;
  counterAmountPkr?: number;
  message?: string;
  expectedCompletionTime?: string;
  seenByOwner?: boolean;
  rejectionReason?: string;
  status: 'pending' | 'countered' | 'accepted' | 'rejected' | 'withdrawn';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  taskId: string;
  senderUid: string;
  senderName: string;
  recipientUid: string;
  text: string;
  messageType: 'text' | 'offer' | 'checkin' | 'system';
  offerAmountPkr?: number;
  readByRecipient: boolean;
  createdAt?: unknown;
}

export interface TaskCheckIn {
  id: string;
  taskId: string;
  helperUid: string;
  type: 'arrived' | 'in_progress' | 'completed' | 'checkout';
  note?: string;
  areaLabel?: string;
  otpVerified?: boolean;
  createdAt?: unknown;
}

export interface PaymentTransaction {
  id: string;
  taskId: string;
  taskTitle: string;
  payerUid: string;
  payeeUid: string;
  grossAmountPkr: number;
  platformFeePkr: number;
  netPayoutPkr: number;
  gateway: PaymentGatewayId;
  status: 'sandbox_authorized' | 'sandbox_released' | 'refunded' | 'disputed';
  referenceCode: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReviewItem {
  id: string;
  taskId: string;
  reviewerUid: string;
  reviewerName: string;
  revieweeUid: string;
  reviewerRole: 'requester' | 'helper';
  overallRating: number;
  communicationRating: number;
  punctualityRating: number;
  qualityRating: number;
  comment?: string;
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  recipientUid: string;
  title: string;
  body: string;
  type: 'offer' | 'chat' | 'status' | 'payment' | 'verification' | 'campus';
  taskId?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface SafetyReport {
  id: string;
  reporterUid: string;
  targetUid?: string;
  taskId?: string;
  category: 'safety' | 'dispute' | 'inappropriate' | 'emergency';
  reason: string;
  details: string;
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
  adminNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: unknown;
}
