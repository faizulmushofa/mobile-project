export type BatchStatusType =
  | "available"
  | "limited"
  | "fermenting"
  | "archived";

export interface CoffeeBatch {
  id: string;
  batchCode: string;
  coffeeName: string;
  shortTitle?: string;
  variety: string;
  origin: string;
  altitude: string;
  farmer: string;
  processMethod: string;
  moistureContent?: string;
  roastLevel: string;
  roastDate: string;
  flavorNotes: string[];
  certificationNumber: string;
  status: "AUTHENTIC" | "REVOKED";
  statusType?: BatchStatusType;
  qrImageUrl: string;
  thumbnailUrl?: string;
  price?: number;
  stockRemaining?: number;
  stockTotal?: number;
  quickPick?: boolean;
}

export interface VerificationResult {
  success: boolean;
  message: string;
  data?: CoffeeBatch;
  verifiedAt: string;
  scannedCode: string;
}
