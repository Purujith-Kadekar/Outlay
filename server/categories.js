export const CATEGORIES = ["components", "food", "travel", "printing", "supplies", "other"];

const RULES = [
  ["components", /electronic|component|robu|sunrom|mouser|digi-?key|arduino|sensor|pcb|circuit|lcsc|evelta|ic\b|resistor/i],
  ["printing", /print|xerox|photo\s*copy|flex|banner|poster|lamina/i],
  ["food", /cafe|café|restaurant|mess|canteen|bakery|pizza|swiggy|zomato|biryani|hotel|juice|tea|coffee|food|snack|sweets|dhaba/i],
  ["travel", /uber|ola\b|rapido|bus|metro|train|irctc|cab|fuel|petrol|diesel|travel/i],
  ["supplies", /stationer|paper|hardware|tape|store|mart|general|bazaar|supermarket|amazon|flipkart|traders|enterprises/i],
];

export function guessCategory(...texts) {
  const hay = texts.filter(Boolean).join(" ");
  for (const [cat, re] of RULES) if (re.test(hay)) return cat;
  return "other";
}
