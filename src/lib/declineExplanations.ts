/** Plain-language explanations for Stripe-style decline codes (demo tooltips). */
export const DECLINE_EXPLANATIONS: Record<string, string> = {
  generic_decline:
    "The card was declined for an unspecified reason. This is the most common and least informative decline code — often issuer-side without a specific code returned.",
  insufficient_funds:
    "The card account had insufficient funds to cover the charge. Common for debit and for subscriptions hitting between pay cycles.",
  lost_card:
    "The issuer reported this card as lost. Future charges should fail until the customer updates their payment method.",
  stolen_card:
    "The issuer reported this card as stolen. Treat as high-risk; the customer must replace the card on file.",
  expired_card:
    "The card is past its expiration date. The customer needs to enter a new expiry or replace the card.",
  incorrect_cvc:
    "The CVC did not match the issuer’s records. Often a data-entry issue or an old card on file.",
  processing_error:
    "A temporary network or processor error occurred. Retries may succeed; investigate if clustered in time or region.",
  do_not_honor:
    "The issuer declined without a more specific reason (legacy/generic bank response). Can indicate risk rules or account restrictions.",
  card_velocity_exceeded:
    "Too many attempts in a short window for this card or merchant pattern. Issuers throttle to limit fraud or abuse.",
  fraudulent:
    "The charge was blocked as suspected fraud by the issuer or network. Review velocity, MCC, and customer history.",
};

export function getDeclineExplanation(reasonCode: string): string {
  return (
    DECLINE_EXPLANATIONS[reasonCode] ??
    "Issuer-specific decline; check the network code and Stripe docs for detail."
  );
}
