export type Role = "user" | "driver" | "admin";

export interface Account {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: Role;
  status?: "active" | "inactive" | "blocked";
  avatarUrl?: string | null;
  driverApprovalStatus?:
    | "not_submitted"
    | "pending"
    | "approved"
    | "changes_requested"
    | "rejected"
    | null;
  isOnline?: boolean | null;
  averageRating?: number;
  completedDeliveries?: number;
}

export interface Wilaya {
  id?: string;
  code: string;
  nameAr: string;
  nameFr: string;
  center: { coordinates: [number, number] };
}

export interface Stop {
  wilaya?: Wilaya;
  address: string;
  location: { coordinates: [number, number] };
}

export interface DeliveryRequest {
  id: string;
  _id?: string;
  pickup: Stop;
  destination: Stop;
  productDescription: string;
  category: string;
  weightKg: number;
  requiresRefrigeration: boolean;
  preferredDate: string;
  publicationMode?: "now" | "scheduled";
  publishedAt?: string;
  matchingExpiresAt?: string;
  matchingStatus?: "open" | "no_drivers";
  status: string;
  createdAt?: string;
}

export interface Delivery {
  id: string;
  _id?: string;
  status: string;
  request?: DeliveryRequest;
  sender?: Account;
  driver?: Account;
  acceptedOffer?: {
    amountDA: number;
    driverTakeDA?: number;
    yasgoTakeDA?: number;
  };
  arrivalRadiusMeters?: number;
  createdAt?: string;
}

export interface Offer {
  id: string;
  requestId: string;
  tripId: string;
  driverId: string;
  senderId?: string;
  createdById: string;
  respondsToId?: string | null;
  amountDA: number;
  driverTakeDA?: number;
  yasgoTakeDA?: number;
  status: string;
  expiresAt: string;
  createdAt: string;
}

export interface PublicProfile {
  id: string;
  fullName: string;
  avatarUrl?: string | null;
  role: Role;
  averageRating?: number;
  completedDeliveries?: number;
  isVerifiedDriver?: boolean;
  vehicleSummary?: {
    make: string;
    model: string;
    year: number;
    capacityKg: number;
    hasRefrigeration: boolean;
  } | null;
}

export interface PriceEstimate {
  currency: "DA";
  minimum: number;
  maximum: number;
  factors?: { distanceKm?: number; [key: string]: unknown };
}

export interface LocationUpdate {
  deliveryId?: string;
  location?: { type?: "Point"; coordinates: [number, number] };
  accuracyMeters?: number;
  recordedAt?: string;
  arrivalEligibility?: {
    canMarkArrived: boolean;
    distanceMeters: number | null;
    radiusMeters: number;
    reason?: string | null;
  };
}

export interface Vehicle {
  id: string;
  make: string;
  model: string;
  year: number;
  registrationNumber: string;
  capacityKg: number;
  capacityVolumeM3?: number;
  hasRefrigeration: boolean;
  isActive: boolean;
}

export type DriverDocument =
  "driver_license" | "criminal_record" | "vehicle_registration";

export interface DriverApplication {
  id: string;
  vehicleId: string;
  licenceNumber: string;
  licenceIssuedAt: string;
  driverLicenseFileId: string;
  casierJudiciaireNumber: string;
  criminalRecordFileId: string;
  status: "pending" | "approved" | "changes_requested" | "rejected";
  requestedDocuments?: DriverDocument[];
  decisionNote?: string;
  submittedAt?: string;
}

export interface Trip {
  id: string;
  departure: Stop;
  arrival?: Stop;
  departureAt: string;
  shift: "day" | "night";
  status: string;
  vehicle: Vehicle;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message?: string;
}
export interface Paginated<T> {
  items: T[];
  pagination: { page: number; limit: number; total: number; pages: number };
}
