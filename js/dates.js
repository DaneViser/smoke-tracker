// Date formatting in the current language. (Day keys and week maths come in M1 / M6.)

import { lang } from "./state.js";

export const locale = () => lang === "sr" ? "sr-Latn-RS" : "en-GB";
// "Friday, 11 December" / "petak, 11. decembar"
export const fmtDayLong = d => new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "long" }).format(d);
