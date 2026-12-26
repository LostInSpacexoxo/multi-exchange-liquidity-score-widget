import { rank, type Options } from "./markets.js";
import { fetchBook } from "./books.js";
export * from "./scoring.js";
export {
  venues,
  market,
  fixtureBook,
  type Snapshot,
  type Options,
  type Venue,
} from "./markets.js";
export { fetchBook };
export function score(options: Options = {}) {
  return rank(options, fetchBook);
}
