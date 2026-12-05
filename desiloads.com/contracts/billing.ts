export const billingPlans = {
  carrier: {
    label: "DesiLoads Carrier",
    amounts: { USD: 3900, CAD: 5500 },
  },
  broker: {
    label: "DesiLoads Broker",
    amounts: { USD: 9900, CAD: 13900 },
  },
} as const;

export type BillingPlan = keyof typeof billingPlans;
export type BillingCurrency = keyof (typeof billingPlans)[BillingPlan]["amounts"];
