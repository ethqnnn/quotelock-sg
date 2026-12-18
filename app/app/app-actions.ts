import type { DashboardActions } from "@/lib/dashboard-types";
import {
  chaseQuoteAction,
  createQuoteAction,
  markRemindedAction,
  ownerQuoteAction,
  savePresetsAction,
  saveBusinessAction,
} from "./actions";

/** The server actions behind every dashboard screen (the demo passes localStorage versions instead). */
export const APP_ACTIONS: DashboardActions = {
  createQuote: createQuoteAction,
  ownerAction: ownerQuoteAction,
  recordChase: chaseQuoteAction,
  saveBusiness: saveBusinessAction,
  savePresets: savePresetsAction,
  markReminded: markRemindedAction,
};
