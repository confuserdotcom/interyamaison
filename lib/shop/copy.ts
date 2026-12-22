// The shop's words, every area together, for server code and pages. A component that runs in the
// browser imports its own area from ./copy/<area> instead, so it does not ship the rest (CON-352).

import { navWords } from "./copy/nav";
import { shopWords } from "./copy/shop";
import { productWords } from "./copy/product";
import { trustWords } from "./copy/trust";
import { cartWords } from "./copy/cart";
import { checkoutWords } from "./copy/checkout";
import { doneWords } from "./copy/done";
import { payWords } from "./copy/pay";
import { keepWords } from "./copy/keep";
import { receiptWords } from "./copy/receipt";
import { findWords } from "./copy/find";
import { payInfoWords } from "./copy/payInfo";
import { studioWords } from "./copy/studio";
import { photoWords } from "./copy/photo";
import { guideWords } from "./copy/guide";
import { assistantWords } from "./copy/assistant";
import { homeWords } from "./copy/home";
import { favWords } from "./copy/fav";

const fr = {
  nav: navWords.fr,
  shop: shopWords.fr,
  product: productWords.fr,
  trust: trustWords.fr,
  cart: cartWords.fr,
  checkout: checkoutWords.fr,
  done: doneWords.fr,
  pay: payWords.fr,
  keep: keepWords.fr,
  receipt: receiptWords.fr,
  find: findWords.fr,
  payInfo: payInfoWords.fr,
  studio: studioWords.fr,
  photo: photoWords.fr,
  guide: guideWords.fr,
  assistant: assistantWords.fr,
  home: homeWords.fr,
  fav: favWords.fr,
};

export type ShopCopy = typeof fr;

const en: ShopCopy = {
  nav: navWords.en,
  shop: shopWords.en,
  product: productWords.en,
  trust: trustWords.en,
  cart: cartWords.en,
  checkout: checkoutWords.en,
  done: doneWords.en,
  pay: payWords.en,
  keep: keepWords.en,
  receipt: receiptWords.en,
  find: findWords.en,
  payInfo: payInfoWords.en,
  studio: studioWords.en,
  photo: photoWords.en,
  guide: guideWords.en,
  assistant: assistantWords.en,
  home: homeWords.en,
  fav: favWords.en,
};

export const shopCopy = { fr, en };
