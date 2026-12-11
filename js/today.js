// Today screen: date in the header and the big craving counter.
// The counter is 0 until M1 adds the "I want one" button and saved cravings.

import { $ } from "./dom.js";
import { tn } from "./state.js";
import { fmtDayLong } from "./dates.js";

export function renderToday() {
  const n = 0;
  $("todayDate").textContent = fmtDayLong(new Date());
  $("cravingCount").textContent = String(n);
  $("cravingLabel").textContent = tn("cravingsToday", n);
}
