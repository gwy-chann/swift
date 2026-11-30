/**
 * Terminology and Navigation Contracts for SIAA-117
 */

export interface TerminologyItemContract {
  key: string;
  legacyTerm: string;
  beginnerTerm: string;
  dualLabel: string;
  definition: string;
  searchTags: string[];
}

export const TERMINOLOGY_DICTIONARY: Record<string, TerminologyItemContract> = {
  pos: {
    key: "pos",
    legacyTerm: "Fast-Lane POS",
    beginnerTerm: "Cash Register (Checkout)",
    dualLabel: "Cash Register (Checkout)",
    definition: "The screen where customer sales are rung up and paid.",
    searchTags: ["pos", "register", "cashier", "checkout", "counter", "sales", "ring up"],
  },
  workOrders: {
    key: "workOrders",
    legacyTerm: "Work Order Queue",
    beginnerTerm: "Repair Jobs (Work Orders)",
    dualLabel: "Repair Jobs (Work Orders)",
    definition: "Active motorcycle repair tickets for mechanics in the shop.",
    searchTags: ["work order", "queue", "ro", "repair", "mechanic", "jobs", "fix bike"],
  },
  shelfFinder: {
    key: "shelfFinder",
    legacyTerm: "Stock & Shelf Finder",
    beginnerTerm: "Find Parts & Shelf Location",
    dualLabel: "Find Parts & Shelf Location",
    definition: "Search an item and see which shelf or bin it sits on.",
    searchTags: ["shelf", "bin", "locator", "finder", "location", "parts", "where is part"],
  },
  compat: {
    key: "compat",
    legacyTerm: "Model Fitment Search",
    beginnerTerm: "Check What Fits (Compatibility)",
    dualLabel: "Check What Fits (Motorcycle Compatibility)",
    definition: "Check which motorcycle brands and models can use a specific part.",
    searchTags: ["fitment", "compatibility", "fits", "model", "motorcycle", "bike", "parts match"],
  },
  priceCheck: {
    key: "priceCheck",
    legacyTerm: "Item Code Price Check",
    beginnerTerm: "Quick Price Checker",
    dualLabel: "Quick Price Checker",
    definition: "Scan a barcode or enter an item code to quickly look up retail and wholesale prices.",
    searchTags: ["price", "check", "checker", "lookup", "barcode", "cost", "item code"],
  },
  history: {
    key: "history",
    legacyTerm: "Purchase History",
    beginnerTerm: "Daily Register History & Past Receipts",
    dualLabel: "Daily Register History & Past Receipts",
    definition: "View past sales from the current shift, reprint customer receipts, and review drawer totals.",
    searchTags: ["history", "receipts", "past sales", "reprint", "transactions", "register log"],
  },
  clock: {
    key: "clock",
    legacyTerm: "Punch Clock",
    beginnerTerm: "Time Clock (Clock In / Out)",
    dualLabel: "Time Clock (Clock In / Out)",
    definition: "Record your daily shift start, breaks, and shift end attendance.",
    searchTags: ["clock", "punch", "time clock", "attendance", "shift", "clock in", "clock out", "hours"],
  },
  manual: {
    key: "manual",
    legacyTerm: "Standard Operating Procedures (SOP)",
    beginnerTerm: "Step-by-Step Guides (How-To)",
    dualLabel: "Step-by-Step Guides (How-To)",
    definition: "Easy-to-follow instructions for opening registers, repairing bikes, and managing stock.",
    searchTags: ["manual", "sop", "guide", "how-to", "help", "instructions", "training"],
  },
  cashFloat: {
    key: "cashFloat",
    legacyTerm: "Starting Cash Float",
    beginnerTerm: "Starting Drawer Money (Change Fund)",
    dualLabel: "Starting Drawer Money (Change Fund)",
    definition: "The cash bills and coins placed into the cash drawer at shift start to give change to customers.",
    searchTags: ["float", "change fund", "starting money", "drawer money", "coins", "change cash"],
  },
  drawerCount: {
    key: "drawerCount",
    legacyTerm: "Drawer Balancing / Reconciliation",
    beginnerTerm: "End-of-Day Cash Drawer Count",
    dualLabel: "End-of-Day Cash Drawer Count (Balancing)",
    definition: "Counting total cash bills and coins in the drawer to ensure it matches computer sales records.",
    searchTags: ["balancing", "reconciliation", "drawer count", "end of day", "close register", "count cash"],
  },
  discrepancy: {
    key: "discrepancy",
    legacyTerm: "Discrepancy (Over / Short)",
    beginnerTerm: "Cash Difference (Extra or Missing Money)",
    dualLabel: "Cash Difference (Over or Short)",
    definition: "Any difference between the physical cash counted in the drawer and what the computer expected.",
    searchTags: ["discrepancy", "over", "short", "missing cash", "extra money", "difference", "unbalanced"],
  },
  cashDrop: {
    key: "cashDrop",
    legacyTerm: "Cash Drop / Skim",
    beginnerTerm: "Safe Drop (Transfer Cash to Safe)",
    dualLabel: "Safe Drop (Move Excess Cash to Store Safe)",
    definition: "Moving large bills (e.g. 1000 and 500 peso bills) from the drawer to the secure safe during a busy shift.",
    searchTags: ["skim", "drop", "safe drop", "store safe", "excess cash", "large bills", "deposit"],
  },
};
