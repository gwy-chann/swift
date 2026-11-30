import type { RoleManualData } from "./types.ts";

export const MANUAL_CASHIER: RoleManualData = {
  role: "cashier",
  title: "Cashier User Manual",
  roleBadge: "Front Counter Register",
  roleMission:
    "Handle customer counter checkout, accurately scan parts, calculate change, collect cash and electronic payments, print official receipts, answer quick price questions, and balance the cash drawer.",
  quickstartSummary:
    "Essential guide for cashier operations: shift clocking, POS ringing, receipt handling, and daily drawer balancing.",
  cheatSheetTitle: "Cashier Fast-Lane Counter Cheat-Sheet",
  onboardingTasks: [
    {
      id: "c-onb-1",
      title: "Clock into Shift Terminal",
      description: "Navigate to Punch Clock (/staff/clock) and enter your assigned 4-digit PIN to begin your shift.",
      estimatedMinutes: 2,
    },
    {
      id: "c-onb-2",
      title: "Verify Register Hardware & Cash Drawer",
      description: "Check barcode scanner laser, ensure thermal paper is installed in printer, and count starting cash float.",
      estimatedMinutes: 3,
    },
    {
      id: "c-onb-3",
      title: "Execute Test Barcode Scan",
      description: "Open Fast-Lane POS (/staff/pos) and scan any retail item or perform a Price Check (/staff/pricecheck).",
      estimatedMinutes: 2,
    },
    {
      id: "c-onb-4",
      title: "Review Receipt Reprinting Flow",
      description: "Visit Purchase History (/staff/history) to understand how customer duplicate receipts are retrieved.",
      estimatedMinutes: 3,
    },
  ],
  procedures: [
    {
      id: "cashier-clock",
      title: "Shift Punch Clock",
      routePath: "/staff/clock",
      routeLabel: "Go to Punch Clock",
      summary: "How to punch in at shift start, log break periods, and punch out at the end of the work day.",
      tags: ["shift", "clock", "pin", "attendance", "break"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Click 'Punch Clock' in the staff navigation or visit /staff/clock.",
          detail: "Locate the digital clock display showing active terminal time.",
        },
        {
          stepNumber: 2,
          actionVerb: "Select",
          instruction: "Select your profile name from the active staff dropdown or PIN modal.",
        },
        {
          stepNumber: 3,
          actionVerb: "Enter",
          instruction: "Enter your confidential 4-digit PIN on the keypad.",
          detail: "Never share your PIN with other staff members.",
        },
        {
          stepNumber: 4,
          actionVerb: "Click",
          instruction: "Click 'Time In' at shift start, or 'Start Break' / 'Time Out' when concluding duties.",
        },
      ],
      alerts: [
        {
          type: "important",
          title: "Attendance Requirement",
          message: "You must be clocked into an active shift before POS transactions will allow cash checkout.",
        },
        {
          type: "tip",
          title: "Shift Timer",
          message: "The top navigation bar displays your live elapsed shift time once clocked in.",
        },
      ],
    },
    {
      id: "cashier-pos",
      title: "Point of Sale (POS) Counter Checkout",
      routePath: "/staff/pos",
      routeLabel: "Open Fast-Lane POS",
      summary: "Step-by-step cashier checkout guide: scanning parts, adjusting quantities, applying discounts, and collecting payment.",
      tags: ["pos", "checkout", "barcode", "payment", "cash", "tender", "receipt"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Scan",
          instruction: "Scan product barcode with the handheld scanner or type the part SKU/name in the search bar.",
          detail: "The item immediately appears in the active cart with wholesale/retail pricing.",
        },
        {
          stepNumber: 2,
          actionVerb: "Select",
          instruction: "Adjust quantities using the '+' and '-' buttons or type the desired quantity directly.",
        },
        {
          stepNumber: 3,
          actionVerb: "Enter",
          instruction: "Optionally enter customer details (Walk-in, VIP, or Fleet Account) for warranty recording.",
        },
        {
          stepNumber: 4,
          actionVerb: "Select",
          instruction: "Apply authorized customer discounts or wholesale pricing toggle if applicable.",
        },
        {
          stepNumber: 5,
          actionVerb: "Click",
          instruction: "Click 'Proceed to Payment' to trigger the tender modal.",
        },
        {
          stepNumber: 6,
          actionVerb: "Select",
          instruction: "Select tender method: Cash, GCash / Digital QR, or Credit / Debit Card.",
        },
        {
          stepNumber: 7,
          actionVerb: "Enter",
          instruction: "Enter Cash Tendered amount; the system calculates exact change due in real time.",
        },
        {
          stepNumber: 8,
          actionVerb: "Print",
          instruction: "Click 'Complete Sale' to open cash drawer and print the official thermal receipt.",
        },
      ],
      alerts: [
        {
          type: "tip",
          title: "Scanner Alignment",
          message: "Hold the barcode scanner approximately 3 to 5 inches away at a 45-degree angle for instant recognition.",
        },
        {
          type: "important",
          title: "Cash Verification",
          message: "Always count cash bills twice in front of the customer before entering the tendered amount.",
        },
        {
          type: "caution",
          title: "Manager Override",
          message: "Discounts exceeding 15% or manual price adjustments require a Manager PIN elevation.",
        },
      ],
    },
    {
      id: "cashier-pricecheck",
      title: "Fast Price & Stock Check",
      routePath: "/staff/pricecheck",
      routeLabel: "Open Price Checker",
      summary: "Quickly scan an item or type a part number to provide price and quantity on hand without opening a new cart.",
      tags: ["price", "stock", "lookup", "barcode", "compatibility"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Navigate to 'Item Code Price Check' (/staff/pricecheck).",
        },
        {
          stepNumber: 2,
          actionVerb: "Scan",
          instruction: "Scan the product barcode directly, or type the SKU / product title into the search field.",
        },
        {
          stepNumber: 3,
          actionVerb: "Review",
          instruction: "Review retail price, wholesale tier price, shelf location (Aisle/Rack/Shelf), and live quantity on hand.",
        },
      ],
      alerts: [
        {
          type: "tip",
          title: "Customer Questions",
          message: "Use this screen when a customer asks 'How much is this?' without disturbing an in-progress POS cart.",
        },
      ],
    },
    {
      id: "cashier-history",
      title: "Sales History & Receipt Reprinting",
      routePath: "/staff/history",
      routeLabel: "View Sales History",
      summary: "Search past transactions by receipt number or time, reprint customer receipts, and review payment status.",
      tags: ["receipt", "history", "reprint", "refund", "transaction"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Click 'Purchase History' in the navigation bar (/staff/history).",
        },
        {
          stepNumber: 2,
          actionVerb: "Enter",
          instruction: "Enter the customer's receipt number (e.g. REC-2026-...) or filter by today's date.",
        },
        {
          stepNumber: 3,
          actionVerb: "Review",
          instruction: "Verify the line items, timestamp, and payment method match the customer inquiry.",
        },
        {
          stepNumber: 4,
          actionVerb: "Print",
          instruction: "Click 'Print Receipt' to generate an authorized duplicate thermal copy.",
        },
      ],
      alerts: [
        {
          type: "important",
          title: "Duplicate Stamp",
          message: "Reprinted receipts automatically feature a [REPRINT] watermark to protect against fraudulent warranty claims.",
        },
      ],
    },
    {
      id: "cashier-drawer",
      title: "Cash Drawer Balancing & End-of-Day Checklist",
      summary: "Step-by-step procedures for cash drawer reconciliation, counting currency denominations, and logging shift turnover.",
      tags: ["reconciliation", "drawer", "cash", "shift end", "turnover", "accounting"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Count",
          instruction: "Remove starting float (e.g., ₱2,000 baseline cash float) and separate it from collected revenue.",
        },
        {
          stepNumber: 2,
          actionVerb: "Count",
          instruction: "Count remaining bills and coins by denomination (₱1000, ₱500, ₱100, ₱50, ₱20, coins).",
        },
        {
          stepNumber: 3,
          actionVerb: "Review",
          instruction: "Compare the counted total against the POS terminal summary 'Total Cash Collected'.",
        },
        {
          stepNumber: 4,
          actionVerb: "Inspect",
          instruction: "Note any variance on the daily cash turnover envelope and deliver funds to the Store Administrator.",
        },
      ],
      alerts: [
        {
          type: "important",
          title: "Double-Count Protocol",
          message: "Both the closing Cashier and the Store Administrator must witness and countersign the cash envelope.",
        },
        {
          type: "caution",
          title: "Variance Logging",
          message: "Any cash discrepancy over ₱50 must be reported immediately with an audit notation.",
        },
      ],
    },
  ],
  faqs: [
    {
      id: "c-faq-1",
      question: "What should I do if a barcode is scratched or cannot be scanned?",
      answer:
        "Type the human-readable numbers printed below the barcode directly into the POS search bar, or search by part name (e.g. 'Honda Click Drive Belt'). If still unfound, use the 'Type SKU Manually' button or verify the code via the Price Checker.",
    },
    {
      id: "c-faq-2",
      question: "What if a customer changes their mind midway through payment?",
      answer:
        "Click the 'Cancel' or 'Dismiss' button on the Payment Modal. The cart items will remain intact so you can add or remove items without losing the customer's staged order.",
    },
    {
      id: "c-faq-3",
      question: "What should I do if the thermal receipt printer runs out of paper?",
      answer:
        "Replace the roll with standard 80mm thermal paper, making sure the paper feeds from underneath the roll. Once the cover clicks shut, go to Purchase History (/staff/history) and click 'Print Receipt' for the latest transaction.",
    },
    {
      id: "c-faq-4",
      question: "Can I accept GCash and Cash in a split payment?",
      answer:
        "Yes. In the payment tender screen, select Split Payment, enter the GCash reference number and amount collected, then process the remaining balance in Cash.",
    },
  ],
  cheatSheetSections: [
    {
      id: "c-cs-1",
      heading: "Counter Quick Keys & Shortcuts",
      keyPoints: [
        "F1 / Barcode: Immediate focus on product scan input",
        "F4 / Payment: Jump straight to Tender screen",
        "ESC: Dismiss active modals (Cancel / Close)",
        "+ / -: Increment or decrement item quantity in cart",
      ],
      alert: "Never leave register unattended without locking screen or clocking out.",
    },
    {
      id: "c-cs-2",
      heading: "Counter Payment Policy",
      keyPoints: [
        "Cash: Announce amount received ('Out of 1,000 pesos') before opening drawer.",
        "GCash: Confirm 13-digit reference number matches customer's SMS receipt before tapping Complete.",
        "Cards: Ensure terminal slip approved status before handing goods over.",
      ],
    },
    {
      id: "c-cs-3",
      heading: "End-of-Shift Routine",
      keyPoints: [
        "1. Clock out on Punch Clock (/staff/clock).",
        "2. Separate ₱2,000 float from daily revenue.",
        "3. Bundle currency by denomination facing upright.",
        "4. Hand turnover pouch to Store Administrator.",
      ],
    },
  ],
};

export const MANUAL_MECHANIC: RoleManualData = {
  role: "mechanic",
  title: "Mechanic & Workshop Technician Manual",
  roleBadge: "Service Bay Operations",
  roleMission:
    "Perform vehicle inspections, diagnose mechanical and electrical issues, create and fulfill repair work orders, record replacement parts used from the stockroom, verify motorcycle compatibility, and complete test-drives.",
  quickstartSummary:
    "Operational guide for workshop mechanics: clocking in, managing work order lifecycle, verifying vehicle fitment in MotoMatcher, and requisitioning workshop parts.",
  cheatSheetTitle: "Workshop Bay Quick Reference Cheat-Sheet",
  onboardingTasks: [
    {
      id: "m-onb-1",
      title: "Clock In on Workshop Terminal",
      description: "Log into /staff/clock with your technician PIN to activate your service bay availability.",
      estimatedMinutes: 2,
    },
    {
      id: "m-onb-2",
      title: "Inspect Active Work Order Queue",
      description: "Visit /staff/work-orders to see today's pending motorcycles and customer complaints.",
      estimatedMinutes: 3,
    },
    {
      id: "m-onb-3",
      title: "Test MotoMatcher Vehicle Search",
      description: "Open /staff/compat, select 'Yamaha -> NMAX 155 -> 2024' to understand fitment filtering.",
      estimatedMinutes: 3,
    },
    {
      id: "m-onb-4",
      title: "Verify Stockroom Shelf Locators",
      description: "Use /staff/search to find bin locations for common maintenance items (engine oils, spark plugs, brake pads).",
      estimatedMinutes: 2,
    },
  ],
  procedures: [
    {
      id: "mechanic-clock",
      title: "Shift Punch Clock",
      routePath: "/staff/clock",
      routeLabel: "Go to Punch Clock",
      summary: "How to clock in at workshop shift start and log out at shift completion.",
      tags: ["clock", "attendance", "technician", "pin", "shift"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Open the Punch Clock (/staff/clock) on the workshop bay tablet or counter terminal.",
        },
        {
          stepNumber: 2,
          actionVerb: "Select",
          instruction: "Select your technician profile from the staff roster.",
        },
        {
          stepNumber: 3,
          actionVerb: "Enter",
          instruction: "Enter your 4-digit PIN.",
        },
        {
          stepNumber: 4,
          actionVerb: "Click",
          instruction: "Click 'Time In' to register your active workshop availability.",
        },
      ],
      alerts: [
        {
          type: "tip",
          title: "Service Bay Utilization",
          message: "Clocking in updates the live executive dashboard showing active technician bays available for customer jobs.",
        },
      ],
    },
    {
      id: "mechanic-work-orders",
      title: "Workshop Work Order Lifecycle",
      routePath: "/staff/work-orders",
      routeLabel: "Open Work Order Queue",
      summary: "Complete lifecycle: intake, diagnostic inspection, parts attachment, labor service logging, and customer handover.",
      tags: ["work order", "repairs", "service", "motorcycle", "parts", "labor"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Click 'New Work Order' to intake an incoming motorcycle.",
          detail: "Record Plate Number, Make/Model, Odometer reading, and the customer's reported symptoms.",
        },
        {
          stepNumber: 2,
          actionVerb: "Inspect",
          instruction: "Inspect the vehicle and change status from 'Pending Inspection' to 'In Progress'.",
        },
        {
          stepNumber: 3,
          actionVerb: "Select",
          instruction: "Attach installed spare parts from inventory to the repair ticket.",
          detail: "Search by part name or scan the part barcode. This automatically deducts stock and bills the ticket.",
        },
        {
          stepNumber: 4,
          actionVerb: "Enter",
          instruction: "Log flat-rate labor services (e.g. 'Carburetor Cleaning', 'Brake Pad Replacement', 'Oil Change').",
        },
        {
          stepNumber: 5,
          actionVerb: "Review",
          instruction: "Test-drive and inspect safety items, then click 'Mark Completed' to send ticket to Cashier for checkout.",
        },
      ],
      alerts: [
        {
          type: "important",
          title: "Parts Deductions",
          message: "Always attach parts to the work order before physically mounting them on the motorcycle to ensure stock records balance.",
        },
        {
          type: "caution",
          title: "Completion Lock",
          message: "Do not mark a work order complete if additional parts are still pending from the stockroom.",
        },
      ],
    },
    {
      id: "mechanic-compat",
      title: "MotoMatcher Parts Compatibility Check",
      routePath: "/staff/compat",
      routeLabel: "Open MotoMatcher",
      summary: "Filter by Motorcycle Brand -> Model -> Year to confirm exact fitment before opening parts packaging.",
      tags: ["motomatcher", "compatibility", "fitment", "honda", "yamaha", "suzuki", "kawasaki"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Select",
          instruction: "Select Motorcycle Brand (e.g., Honda, Yamaha, Suzuki, Kawasaki).",
        },
        {
          stepNumber: 2,
          actionVerb: "Select",
          instruction: "Select Model (e.g., Click 125i/150i, NMAX 155, Aerox, Raider 150, Wave 110).",
        },
        {
          stepNumber: 3,
          actionVerb: "Select",
          instruction: "Select Year or Engine Displacement category (e.g., 2020-2024 / 155cc).",
        },
        {
          stepNumber: 4,
          actionVerb: "Review",
          instruction: "Review compatible OEM and Aftermarket parts, check fitment badges, and verify on-hand stock.",
        },
      ],
      alerts: [
        {
          type: "tip",
          title: "OEM vs Aftermarket",
          message: "MotoMatcher displays side-by-side spec comparisons so you can advise customers on performance and durability.",
        },
      ],
    },
    {
      id: "mechanic-search",
      title: "Workshop Stock & Shelf Locator Search",
      routePath: "/staff/search",
      routeLabel: "Search Stock & Shelves",
      summary: "How to check stock levels, bin locations, and shelf tags for tires, brake pads, oils, and gaskets.",
      tags: ["stock", "shelf", "bin", "locator", "aisle", "parts"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Enter",
          instruction: "Type part name, specification, or OEM part number into the Stock Finder search field.",
        },
        {
          stepNumber: 2,
          actionVerb: "Review",
          instruction: "Locate the shelf badge (e.g. 'Aisle B - Rack 2 - Shelf 3 - Bin 14').",
        },
        {
          stepNumber: 3,
          actionVerb: "Verify",
          instruction: "Check that the on-hand quantity is greater than 0 before promising the repair to a customer.",
        },
      ],
      alerts: [
        {
          type: "caution",
          title: "Low Stock Warning",
          message: "If stock is below threshold (amber indicator), notify the Inventory Clerk before opening the final unit.",
        },
      ],
    },
  ],
  faqs: [
    {
      id: "m-faq-1",
      question: "What if MotoMatcher shows universal fitment for a part?",
      answer:
        "Universal fitment parts (e.g. standard 10W-40 4T engine oil, NGK spark plugs, valve stems) fit multiple models. Always double-check thread pitch and engine oil capacity in the motorcycle service manual.",
    },
    {
      id: "m-faq-2",
      question: "What if a customer requests additional repairs midway through an ongoing job?",
      answer:
        "Open the active work order, click 'Add Labor Item' or 'Attach Parts', and record the new services. Contact the customer to obtain verbal or written consent before installing parts that exceed the initial estimate.",
    },
    {
      id: "m-faq-3",
      question: "What if a brand new replacement part is defective out of the box?",
      answer:
        "Do not install it. Hand the part back to the Inventory Clerk with the packaging, who will log it as a supplier return and issue a replacement from stock.",
    },
    {
      id: "m-faq-4",
      question: "How is labor cost billed to the customer?",
      answer:
        "Labor rates are predefined in the system schedule (flat rate or hourly). When you select the service name in the work order, the standard fee is automatically added to the customer's checkout balance.",
    },
  ],
  cheatSheetSections: [
    {
      id: "m-cs-1",
      heading: "Work Order Status Checklist",
      keyPoints: [
        "1. Intake: Record Plate #, Make/Model, Odometer, Complaint.",
        "2. Diagnosis: Inspect motorcycle, check MotoMatcher compatibility.",
        "3. In Progress: Log labor services & attach all used parts.",
        "4. Quality Check: Test drive, check brakes/lights/fluids.",
        "5. Complete: Mark Complete -> Cashier prints final bill.",
      ],
      alert: "Never release motorcycle keys to customer without Cashier checkout confirmation.",
    },
    {
      id: "m-cs-2",
      heading: "Common Fluid Capacities (Quick Guide)",
      keyPoints: [
        "Honda Click 125/150: Engine Oil 0.8L (10W-30), Gear Oil 120ml",
        "Yamaha NMAX 155: Engine Oil 0.9L (10W-40), Gear Oil 150ml",
        "Yamaha Aerox 155: Engine Oil 0.9L (10W-40), Gear Oil 150ml",
        "Suzuki Raider 150: Engine Oil 1.0L (10W-40)",
      ],
    },
  ],
};

export const MANUAL_INVENTORY: RoleManualData = {
  role: "inventory",
  title: "Inventory Clerk User Manual",
  roleBadge: "Stockroom & Supply Chain",
  roleMission:
    "Oversee stockroom inventory, receive deliveries from suppliers, verify item quantities and barcodes, update catalog details, track shelf/bin storage locations, monitor low-stock thresholds, and perform stock audits.",
  quickstartSummary:
    "Complete stockroom manual: receiving supplier deliveries, catalog SKU registrations, shelf tagging, low-stock reordering, and physical cycle count audits.",
  cheatSheetTitle: "Stockroom & Warehouse Operations Cheat-Sheet",
  onboardingTasks: [
    {
      id: "i-onb-1",
      title: "Clock into Shift",
      description: "Log into /staff/clock with your inventory clerk PIN to record stockroom attendance.",
      estimatedMinutes: 2,
    },
    {
      id: "i-onb-2",
      title: "Inspect Low-Stock Threshold Dashboard",
      description: "Open /admin/inventory or Stock Search to inspect items flagged with amber/red reorder warnings.",
      estimatedMinutes: 3,
    },
    {
      id: "i-onb-3",
      title: "Verify Barcode Test Scan",
      description: "Use /staff/pricecheck to scan a randomly chosen shelf item and confirm shelf label matches system price.",
      estimatedMinutes: 3,
    },
    {
      id: "i-onb-4",
      title: "Review Receiving & Inbound Inspection Area",
      description: "Familiarize yourself with the inbound staging bench and stock quarantine area for defective items.",
      estimatedMinutes: 2,
    },
  ],
  procedures: [
    {
      id: "inventory-receiving",
      title: "Receiving Stock & Inbound Deliveries",
      summary: "Step-by-step receiving: matching invoices against physical packing slips, quality inspection, and logging batch counts.",
      tags: ["receiving", "inbound", "supplier", "delivery", "invoice", "batch"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Inspect",
          instruction: "Compare the delivery receipt / bill of lading against the supplier packing slip and purchase order.",
        },
        {
          stepNumber: 2,
          actionVerb: "Count",
          instruction: "Physically count carton quantities and inspect cartons for shipping damage or water exposure.",
        },
        {
          stepNumber: 3,
          actionVerb: "Scan",
          instruction: "Scan sample items from each carton to verify barcodes match catalog records.",
        },
        {
          stepNumber: 4,
          actionVerb: "Enter",
          instruction: "Navigate to Stock Adjustment (/admin/inventory) and log the inbound quantity and unit purchase cost.",
        },
        {
          stepNumber: 5,
          actionVerb: "Select",
          instruction: "Move verified stock from the staging area to assigned warehouse shelf and bin locations.",
        },
      ],
      alerts: [
        {
          type: "important",
          title: "Damaged Goods Protocol",
          message: "Never accept damaged goods into active stock. Document damage with photos and note discrepancies on the delivery slip.",
        },
        {
          type: "tip",
          title: "FIFO Protocol",
          message: "Place newly received inventory behind older stock on shelves (First-In, First-Out) to prevent shelf expiration of oils and seals.",
        },
      ],
    },
    {
      id: "inventory-catalog",
      title: "Parts Catalog Management & Location Tagging",
      routePath: "/admin/inventory",
      routeLabel: "Go to Parts Catalog",
      summary: "How to register new parts, assign SKU codes, barcode numbers, categories, and physical aisle/shelf/bin tags.",
      tags: ["catalog", "sku", "barcode", "shelf", "bin", "locator", "product"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Open Parts Catalog (/admin/inventory) and click 'Add New Product'.",
        },
        {
          stepNumber: 2,
          actionVerb: "Enter",
          instruction: "Enter Part Name, Brand/Manufacturer, OEM Number, and Category (Engine, Transmission, Brakes, Electrical).",
        },
        {
          stepNumber: 3,
          actionVerb: "Scan",
          instruction: "Scan the manufacturer barcode into the Barcode field (or allow SWIFT to auto-generate an internal SKU).",
        },
        {
          stepNumber: 4,
          actionVerb: "Enter",
          instruction: "Input Aisle, Rack, Shelf, and Bin coordinates (e.g. 'Aisle C, Rack 1, Shelf 4, Bin 08').",
        },
        {
          stepNumber: 5,
          actionVerb: "Review",
          instruction: "Review Cost Price, Markup percentage, and Low-Stock Alert threshold before saving.",
        },
      ],
      alerts: [
        {
          type: "caution",
          title: "Duplicate SKUs",
          message: "The system enforces unique SKU codes. Never reuse an existing SKU for a revised part revision.",
        },
      ],
    },
    {
      id: "inventory-reorder",
      title: "Low-Stock Monitoring & Reorder Warnings",
      routePath: "/admin/inventory",
      routeLabel: "Inspect Low Stock",
      summary: "How to monitor inventory falling below minimum safety thresholds and generate replenishment lists.",
      tags: ["reorder", "low stock", "replenishment", "threshold", "supplier"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "In the Parts Catalog (/admin/inventory), click the 'Low Stock' filter tab.",
        },
        {
          stepNumber: 2,
          actionVerb: "Review",
          instruction: "Review parts where on-hand quantity is less than or equal to the minimum reorder point.",
        },
        {
          stepNumber: 3,
          actionVerb: "Select",
          instruction: "Select items to include in the weekly replenishment batch.",
        },
        {
          stepNumber: 4,
          actionVerb: "Print",
          instruction: "Export or print the replenishment purchase list for Store Administrator approval.",
        },
      ],
      alerts: [
        {
          type: "tip",
          title: "Lead Time Calculation",
          message: "Factor in supplier delivery lead time: high-velocity items like Click brake pads should reorder at 10 units minimum.",
        },
      ],
    },
    {
      id: "inventory-tags",
      title: "Barcode Verification & Shelf Tagging",
      routePath: "/staff/pricecheck",
      routeLabel: "Verify Shelf Barcode",
      summary: "How to test scan barcodes on stockroom shelves and ensure retail shelf tags match active system pricing.",
      tags: ["barcode", "tags", "label", "pricecheck", "shelf"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Scan",
          instruction: "Use a handheld tablet or scanner on /staff/pricecheck to scan physical shelf tags.",
        },
        {
          stepNumber: 2,
          actionVerb: "Verify",
          instruction: "Ensure the displayed description, SKU, and retail price match the physical shelf label exactly.",
        },
        {
          stepNumber: 3,
          actionVerb: "Print",
          instruction: "If prices were updated in the system, print a replacement shelf sticker immediately.",
        },
      ],
      alerts: [
        {
          type: "important",
          title: "Price Integrity",
          message: "Customers must never be charged a higher price at POS than what is visibly printed on the retail shelf tag.",
        },
      ],
    },
    {
      id: "inventory-audits",
      title: "Physical Stock Count Audits & Discrepancies",
      summary: "How to conduct cyclical physical counts, compare against digital ledger counts, and document shrinkage or variance.",
      tags: ["audit", "count", "shrinkage", "variance", "inventory", "reconciliation"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Select",
          instruction: "Select target category or shelf aisle for weekly cycle counting (e.g. Aisle A: Tires & Tubes).",
        },
        {
          stepNumber: 2,
          actionVerb: "Count",
          instruction: "Physically count every unopened item in that aisle without checking system numbers first (blind count).",
        },
        {
          stepNumber: 3,
          actionVerb: "Review",
          instruction: "Compare the physical count against the on-hand quantity in SWIFT.",
        },
        {
          stepNumber: 4,
          actionVerb: "Enter",
          instruction: "If a discrepancy exists, perform a recount. If confirmed, log an adjustment reason: 'Shrinkage', 'Damaged', or 'Audit Correction'.",
        },
      ],
      alerts: [
        {
          type: "caution",
          title: "Audit Trail",
          message: "All stock adjustments write an immutable security record with your user ID and timestamp to /admin/logs.",
        },
      ],
    },
  ],
  faqs: [
    {
      id: "i-faq-1",
      question: "What if a supplier delivered fewer units than stated on the invoice?",
      answer:
        "Do not update system stock to the full invoice quantity. Log only the actual physical units counted, write a shortage note with the delivery driver's signature, and alert the Administrator.",
    },
    {
      id: "i-faq-2",
      question: "What if a replacement part arrives without a barcode?",
      answer:
        "Open the Parts Catalog (/admin/inventory), find the item by SKU, and print an internal SWIFT barcode label to affix directly to the unit's box before shelving.",
    },
    {
      id: "i-faq-3",
      question: "How frequently should cyclical inventory counts be conducted?",
      answer:
        "High-value parts (helmets, carburetors, exhausts) are audited bi-weekly. General fast-moving hardware (plugs, pads, oils) should be cycle-counted once a month.",
    },
    {
      id: "i-faq-4",
      question: "How do I log parts returned by a customer or workshop technician?",
      answer:
        "Inspect the part to ensure seals and packaging are intact. If resalable, perform a 'Return to Stock' adjustment. If damaged or opened, log under 'Damaged / Quarantine' for supplier credit.",
    },
  ],
  cheatSheetSections: [
    {
      id: "i-cs-1",
      heading: "Inbound Receiving 4-Step Checklist",
      keyPoints: [
        "1. Match PO # with Supplier Invoice.",
        "2. Box count & visual damage inspection.",
        "3. Sample barcode scan check.",
        "4. Log quantities into /admin/inventory.",
      ],
      alert: "Never shelve inventory before updating the digital count.",
    },
    {
      id: "i-cs-2",
      heading: "Warehouse Coordinate System",
      keyPoints: [
        "Aisle A: Tires, Rims, Exhausts",
        "Aisle B: Engine Parts, Cylinders, Gaskets",
        "Aisle C: Brake Shoes, Pads, Cables, Fluids",
        "Aisle D: Electrical, Batteries, Bulbs, Relays",
      ],
    },
  ],
};

export const MANUAL_ADMIN: RoleManualData = {
  role: "admin",
  title: "Store Administrator Master Manual",
  roleBadge: "Executive Governance & Master Hub",
  roleMission:
    "Oversee storewide operations, configure system settings, manage staff accounts and attendance, supervise workshop and inventory performance, analyze business profits, and train/audit all staff roles.",
  quickstartSummary:
    "Executive manual: managing employee accounts, tracking real-time attendance, configuring labor pricing and markup rules, inspecting audit logs, and supervising operational staff manuals.",
  cheatSheetTitle: "Store Administrator Governance Cheat-Sheet",
  onboardingTasks: [
    {
      id: "a-onb-1",
      title: "Review Active Staff Roster & Roles",
      description: "Navigate to Staff Management (/admin/users) to confirm active cashiers, mechanics, and clerks.",
      estimatedMinutes: 3,
    },
    {
      id: "a-onb-2",
      title: "Inspect Realtime Attendance Board",
      description: "Open /admin/attendance to monitor active clocked-in employees and overtime logs.",
      estimatedMinutes: 2,
    },
    {
      id: "a-onb-3",
      title: "Review Pricing & Labor Benchmark Rates",
      description: "Visit /admin/rates to confirm shop flat rates and global markup percentages.",
      estimatedMinutes: 3,
    },
    {
      id: "a-onb-4",
      title: "Inspect Financial KPI Trends",
      description: "Open /admin/reports to review 7-day sales totals, COGS breakdown, and net profit margins.",
      estimatedMinutes: 3,
    },
  ],
  procedures: [
    {
      id: "admin-users",
      title: "Staff Account Management & RBAC Permissions",
      routePath: "/admin/users",
      routeLabel: "Go to Staff Management",
      summary: "Create staff accounts, assign operational roles, configure permissions, and reset staff PINs or passwords.",
      tags: ["staff", "users", "rbac", "pin", "permissions", "credentials"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Navigate to Staff Management (/admin/users) and click 'Add Staff Member'.",
        },
        {
          stepNumber: 2,
          actionVerb: "Enter",
          instruction: "Enter full name, email address, and select primary role (Admin, Cashier, Mechanic, Inventory Clerk).",
        },
        {
          stepNumber: 3,
          actionVerb: "Select",
          instruction: "Configure granular permissions (e.g., POS Access, Work Order Access, Stock Adjustment, Manual Pricing Override).",
        },
        {
          stepNumber: 4,
          actionVerb: "Enter",
          instruction: "Assign or reset the staff member's 4-digit punch PIN.",
        },
        {
          stepNumber: 5,
          actionVerb: "Review",
          instruction: "Click 'Save Staff Profile'. The credential takes effect immediately across all terminals.",
        },
      ],
      alerts: [
        {
          type: "important",
          title: "Access Separation",
          message: "Never assign Admin privileges to operational floor personnel unless they hold managerial responsibility.",
        },
      ],
    },
    {
      id: "admin-attendance",
      title: "Attendance Monitoring & Overtime Governance",
      routePath: "/admin/attendance",
      routeLabel: "Go to Staff Attendance",
      summary: "Real-time view of clocked-in personnel, shift logs, overtime hours, and manual attendance correction.",
      tags: ["attendance", "timesheet", "overtime", "clock", "payroll"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Review",
          instruction: "Inspect the live status cards showing active clocked-in employees and current shift elapsed durations.",
        },
        {
          stepNumber: 2,
          actionVerb: "Select",
          instruction: "Filter shift records by date range, department, or individual employee name.",
        },
        {
          stepNumber: 3,
          actionVerb: "Inspect",
          instruction: "Review shift anomalies (missed clock-outs, unexpected early exits, or overtime exceeding 2 hours).",
        },
        {
          stepNumber: 4,
          actionVerb: "Click",
          instruction: "If a staff member forgot to punch out, click 'Edit Shift' to supply the verified exit time with an administrative reason.",
        },
      ],
      alerts: [
        {
          type: "tip",
          title: "Payroll Export",
          message: "Attendance logs can be filtered and exported to CSV for bi-monthly payroll processing.",
        },
      ],
    },
    {
      id: "admin-rates",
      title: "Workshop Labor Rates & Pricing Rules",
      routePath: "/admin/rates",
      routeLabel: "Configure Rates & Markup",
      summary: "Configure hourly benchmark labor fees, set flat rates for common services, and adjust global retail markup percentages.",
      tags: ["rates", "labor", "pricing", "markup", "flat rate", "repairs"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Navigate to Pricing & Labor Rates (/admin/rates).",
        },
        {
          stepNumber: 2,
          actionVerb: "Enter",
          instruction: "Set default workshop hourly benchmark fee (e.g. ₱350.00 / hour).",
        },
        {
          stepNumber: 3,
          actionVerb: "Click",
          instruction: "Click 'Add Flat Rate Service' to define fixed service prices (e.g. 'Standard Oil Change' = ₱150, 'CVT Cleaning' = ₱350).",
        },
        {
          stepNumber: 4,
          actionVerb: "Review",
          instruction: "Adjust Global Markup Rules (OEM markup % vs Aftermarket markup %) to ensure profitability across categories.",
        },
      ],
      alerts: [
        {
          type: "important",
          title: "Immediate Effect",
          message: "Updated labor flat rates and markup percentages immediately reflect in new POS carts and repair work orders.",
        },
      ],
    },
    {
      id: "admin-reports",
      title: "Business Reports & Financial Analytics",
      routePath: "/admin/reports",
      routeLabel: "View Reports & Analytics",
      summary: "Analyze daily/monthly sales totals, profit margins, top-selling parts, mechanic labor revenue, and export accounting data.",
      tags: ["reports", "analytics", "pnl", "revenue", "cogs", "accounting", "export"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Select",
          instruction: "Choose report timeframe: Today, Past 7 Days, Month-to-Date, or Custom Range.",
        },
        {
          stepNumber: 2,
          actionVerb: "Review",
          instruction: "Inspect KPI metrics: Total Gross Revenue, Cost of Goods Sold (COGS), Gross Profit Margin %, and Labor Earnings.",
        },
        {
          stepNumber: 3,
          actionVerb: "Review",
          instruction: "Check Category Breakdown (e.g. Tires 32%, Lubricants 28%, Service Labor 22%).",
        },
        {
          stepNumber: 4,
          actionVerb: "Print",
          instruction: "Click 'Export CSV' to download detailed line-item spreadsheets for accounting audits.",
        },
      ],
      alerts: [
        {
          type: "tip",
          title: "Margin Health",
          message: "Maintain healthy retail gross margins between 25% and 35% on parts, and 65%+ on workshop labor services.",
        },
      ],
    },
    {
      id: "admin-logs",
      title: "Audit & Security Activity Logs",
      routePath: "/admin/logs",
      routeLabel: "Inspect Security Logs",
      summary: "Inspect security events, inventory overrides, price changes, manager elevations, and discount approvals.",
      tags: ["audit", "security", "logs", "forensic", "overrides", "elevation"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Navigate to Audit Logs (/admin/logs).",
        },
        {
          stepNumber: 2,
          actionVerb: "Select",
          instruction: "Filter by Event Type: 'Security / Login', 'Stock Override', 'Price Change', or 'Discount Authorization'.",
        },
        {
          stepNumber: 3,
          actionVerb: "Review",
          instruction: "Inspect timestamp, user ID, terminal IP, previous value, and updated value.",
        },
      ],
      alerts: [
        {
          type: "important",
          title: "Immutable Records",
          message: "All audit log entries are append-only and cannot be edited or deleted by any user or administrator.",
        },
      ],
    },
  ],
  faqs: [
    {
      id: "a-faq-1",
      question: "How do I perform an emergency Manager PIN elevation at a cashier register?",
      answer:
        "When a cashier requests an override (e.g. for a custom discount or price change), tap 'Manager Elevation', enter your Admin PIN, and confirm the authorization. The action is logged to /admin/logs automatically.",
    },
    {
      id: "a-faq-2",
      question: "How do I export sales data for external tax filing?",
      answer:
        "Navigate to Reports & Analytics (/admin/reports), select the relevant month or quarter, and click 'Export Accounting CSV'. The file includes receipt numbers, tax totals, itemized sales, and payment types.",
    },
    {
      id: "a-faq-3",
      question: "What should I do if an employee resigns or loses their access card?",
      answer:
        "Immediately visit Staff Management (/admin/users), click on the employee profile, and toggle status to 'Inactive'. This revokes all active terminal sessions and invalidates their PIN instantly.",
    },
  ],
  cheatSheetSections: [
    {
      id: "a-cs-1",
      heading: "Administrative Daily Checklist",
      keyPoints: [
        "Morning: Confirm all opening staff clocked in on /admin/attendance.",
        "Midday: Inspect active Workshop Work Order turnaround time.",
        "Evening: Receive cash drawer turnover envelope from closing cashier.",
        "Night: Review daily sales totals & gross margin KPIs on /admin/reports.",
      ],
    },
    {
      id: "a-cs-2",
      heading: "Security & Access Standards",
      keyPoints: [
        "1. Never disclose Master Admin PIN to floor staff.",
        "2. Deactivate departed personnel within 1 hour of separation.",
        "3. Review Audit Logs weekly for excessive discount overrides.",
      ],
    },
  ],
};

export const ALL_ROLE_MANUALS: Record<"cashier" | "mechanic" | "inventory" | "admin", RoleManualData> = {
  cashier: MANUAL_CASHIER,
  mechanic: MANUAL_MECHANIC,
  inventory: MANUAL_INVENTORY,
  admin: MANUAL_ADMIN,
};
