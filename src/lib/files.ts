export type UploadFile = { fileName: string; mimeType: string; dataBase64: string };

export const ACCEPTED_FILES = "application/pdf,image/png,image/jpeg,image/webp";
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export function readFileAsBase64(file: File): Promise<UploadFile> {
  return new Promise((resolve, reject) => {
    if (file.size > MAX_UPLOAD_BYTES) return reject(new Error("Files must be 4 MB or smaller."));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read this file."));
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      resolve({ fileName: file.name.slice(0, 200), mimeType: file.type || "application/pdf", dataBase64: comma >= 0 ? result.slice(comma + 1) : result });
    };
    reader.readAsDataURL(file);
  });
}

export function openBase64File(file: { fileName: string | null; mimeType: string | null; dataBase64: string }) {
  const bytes = Uint8Array.from(atob(file.dataBase64), (c) => c.charCodeAt(0));
  const blob = new Blob([bytes], { type: file.mimeType || "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener";
  if (!file.mimeType?.startsWith("image/") && file.mimeType !== "application/pdf") a.download = file.fileName || "document";
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const MILESTONE_LABELS: Record<string, string> = {
  booked: "Booked",
  picked_up: "Picked up",
  in_transit: "In transit",
  delivered: "Delivered",
  pod_uploaded: "POD uploaded",
  payment_received: "Payment received",
};

export const DISPUTE_REASONS: Record<string, string> = {
  non_payment: "Non-payment",
  late_payment: "Late payment",
  rate_dispute: "Rate / rate confirmation dispute",
  cargo_damage: "Cargo damage or shortage",
  late_delivery: "Late delivery",
  no_show: "No-show / fell off",
  double_brokering: "Double brokering / re-brokered",
  fraud: "Fraud or impersonation",
  other: "Other",
};

export const INSURANCE_KINDS: Record<string, string> = {
  auto_liability: "Auto liability",
  cargo: "Cargo",
  general_liability: "General liability",
  contingent_cargo: "Contingent cargo",
  surety_bond: "Surety bond (BMC-84)",
  other: "Other",
};
