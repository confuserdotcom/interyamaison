import { approvePhoto } from "./catalogue/approvePhoto";
import { importSeed } from "./catalogue/importSeed";
import { rejectPhoto } from "./catalogue/rejectPhoto";
import { saveProduct } from "./catalogue/saveProduct";
import { setProductOnline } from "./catalogue/setProductOnline";
import { previewPrices } from "./prices/previewPrices";
import { publishPrices } from "./prices/publishPrices";
import { restorePrices } from "./prices/restorePrices";
import { previewPromotion } from "./promotions/previewPromotion";
import { savePromotion } from "./promotions/savePromotion";
import { setPromotionActive } from "./promotions/setPromotionActive";
import { setPromotionCap } from "./promotions/setPromotionCap";
import { saveShopSettings } from "./shop/saveShopSettings";
import { queueShot, shotStatus } from "./studio/shots";
import { addNote, logCall, logReply } from "./requests/events";
import { draftReply } from "./requests/draftReply";
import { enterRequest } from "./requests/enterRequest";
import { replyWhatsApp } from "./requests/replyWhatsApp";
import { sendEmail } from "./requests/sendEmail";
import { setRequestField } from "./requests/setField";
import { markLead } from "./leads/markLead";
import { saveClient, setClientBlocked } from "./clients/clients";
import { createQuote } from "./quotes/createQuote";
import { acceptQuote, declineQuote, reviseQuote } from "./quotes/decideQuote";
import { saveQuoteDraft } from "./quotes/saveQuoteDraft";
import { emailQuote, markQuoteSent } from "./quotes/sendQuote";
import { addOrderNote, cancelOrder, changeOrderPrice, logOrderReply, moveOrderStep, setOrderDue } from "./orders/order";
import { cancelPayLink, courierPaid, createPayLink, recordPayment, voidPayment } from "./orders/payments";
import { publishGalleryPhoto, setGalleryOk, unpublishGalleryPhoto } from "./orders/gallery";
import { cancelInvoice, emailInvoice, issueInvoice } from "./orders/invoices";
import { planDeliveries } from "./orders/planDeliveries";
import { setItemSteps, showOrderPhoto, tickStep } from "./orders/workshop";
import { openCase, saveCase } from "./aftersales/cases";
import { markReminderSent } from "./reminders/markReminderSent";
import { decideReview } from "./reviews/reviews";
import { convertShopOrder, decideReceipt, recordShopPayment, saveShopOrder } from "./shop/orders";
import { saveVisit, stepVisit } from "./visits/visits";
import { moveDelivery, saveDelivery } from "./deliveries/deliveries";
import { advanceOrders } from "./production/advance";
import { cancelPurchase, receivePurchase, savePurchase, sendPurchase } from "./purchases/purchases";
import { countStock, moveStock, saveMaterial } from "./stock/materials";
import { dropReservation, recalcOrder, reserveByHand } from "./stock/reservations";
import { saveSupplier } from "./stock/suppliers";
import type { AnyCommand } from "./types";

/**
 * Every command, once. The assistant's tool list and the MCP server are made from this list, never
 * written by hand next to it; registry.test.ts checks each entry.
 */
export const COMMANDS: readonly AnyCommand[] = [
  saveProduct, setProductOnline, approvePhoto, rejectPhoto, importSeed,
  saveShopSettings,
  queueShot, shotStatus,
  previewPrices, publishPrices, restorePrices,
  previewPromotion, savePromotion, setPromotionActive, setPromotionCap,
  enterRequest, setRequestField, logReply, logCall, addNote, draftReply, sendEmail, replyWhatsApp,
  markLead,
  createQuote, saveQuoteDraft, markQuoteSent, emailQuote, acceptQuote, declineQuote, reviseQuote,
  saveClient, setClientBlocked,
  moveOrderStep, setOrderDue, changeOrderPrice, cancelOrder, logOrderReply, addOrderNote,
  recordPayment, courierPaid, voidPayment, createPayLink, cancelPayLink,
  tickStep, setItemSteps, showOrderPhoto, setGalleryOk, publishGalleryPhoto, unpublishGalleryPhoto, planDeliveries,
  issueInvoice, cancelInvoice, emailInvoice,
  saveShopOrder, convertShopOrder, recordShopPayment, decideReceipt,
  saveVisit, stepVisit, decideReview, markReminderSent, openCase, saveCase,
  advanceOrders, saveDelivery, moveDelivery,
  saveMaterial, moveStock, countStock, saveSupplier, recalcOrder, reserveByHand, dropReservation,
  savePurchase, sendPurchase, cancelPurchase, receivePurchase,
];

export const commandNamed = (name: string): AnyCommand | undefined => COMMANDS.find((c) => c.name === name);
