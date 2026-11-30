import type { RoleManualData } from "./types.ts";

export const MANUAL_CASHIER: RoleManualData = {
  role: "cashier",
  title: "Cashier User Manual",
  roleBadge: "Front Counter Register",
  roleMission:
    "Ring up customer purchases at the cash register, scan barcodes, calculate change, collect cash and digital payments, print receipt rolls, answer quick price questions, and balance the cash drawer at shift end.",
  quickstartSummary:
    "Essential beginner guide for cashier operations: clocking into your shift, ringing up sales on the cash register, replacing receipt paper rolls, and balancing the cash drawer.",
  cheatSheetTitle: "Cashier Register & Counter Quick-Reference Guide",
  onboardingTasks: [
    {
      id: "c-onb-1",
      title: "Clock into Shift Terminal",
      description: "Navigate to Time Clock (/staff/clock) and enter your assigned 4-digit PIN to begin your shift.",
      estimatedMinutes: 2,
    },
    {
      id: "c-onb-2",
      title: "Verify Cash Register & Starting Drawer Money",
      description: "Check barcode scanner, ensure receipt paper roll is installed in printer, and count starting drawer money.",
      estimatedMinutes: 3,
    },
    {
      id: "c-onb-3",
      title: "Execute Test Barcode Scan",
      description: "Open Cash Register (/staff/pos) and scan any retail item or perform a Quick Price Check (/staff/pricecheck).",
      estimatedMinutes: 2,
    },
    {
      id: "c-onb-4",
      title: "Review Receipt History Flow",
      description: "Visit Receipt History (/staff/history) to understand how duplicate customer receipts are retrieved.",
      estimatedMinutes: 3,
    },
  ],
  procedures: [
    {
      id: "cashier-clock",
      title: "Time Clock",
      routePath: "/staff/clock",
      routeLabel: "Go to Staff Attendance",
      summary: "How to clock in at shift start, record break periods, and clock out when your workday is complete.",
      tags: ["time clock", "clock in", "clock out", "shift", "attendance", "break", "hours", "pin", "punch clock"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Click 'Time Clock' in the staff navigation or visit /staff/clock.",
          detail: "Locate the digital time display showing current terminal time.",
        },
        {
          stepNumber: 2,
          actionVerb: "Select",
          instruction: "Select your name from the active staff profile dropdown or PIN modal.",
        },
        {
          stepNumber: 3,
          actionVerb: "Enter",
          instruction: "Enter your confidential 4-digit PIN on the keypad.",
          detail: "Never share your PIN with anyone.",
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
          message: "You must be clocked into an active shift before the cash register will allow sales checkout.",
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
      title: "Cash Register Counter Sales",
      routePath: "/staff/pos",
      routeLabel: "Open Point of Sale",
      summary: "Step-by-step counter sales guide: scanning items, adjusting quantities, applying customer discounts, and collecting payment.",
      tags: [
        "pos",
        "cash register",
        "checkout",
        "counter",
        "sales",
        "ring up",
        "fast-lane",
        "barcode",
        "payment",
        "cash",
        "tender",
        "receipt",
        "remove item",
        "cancel sale"
      ],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Scan",
          instruction: "Scan product barcode with handheld scanner, or type part number / item code in search bar.",
          detail: "The item immediately appears in the active cart with wholesale and retail pricing.",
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
          instruction: "Click 'Proceed to Payment' to open the payment tender window.",
        },
        {
          stepNumber: 6,
          actionVerb: "Select",
          instruction: "Review the total amount due and open the Cash Tender payment window.",
        },
        {
          stepNumber: 7,
          actionVerb: "Enter",
          instruction: "Enter Cash Tendered amount; the system calculates exact customer change due automatically.",
        },
        {
          stepNumber: 8,
          actionVerb: "Print",
          instruction: "Click 'Complete Sale' to open cash drawer and print the official receipt.",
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
          title: "Manager PIN Required",
          message: "Discounts exceeding 15% or manual price adjustments require a Manager PIN elevation.",
        },
      ],
    },
    {
      id: "cashier-pricecheck",
      title: "Quick Price Checker & Shelf Location Lookup",
      routePath: "/staff/pricecheck",
      routeLabel: "Open Quick Price Checker",
      summary: "Quickly scan an item or type a part number to check price and shelf location without disrupting an in-progress customer sale.",
      tags: [
        "price",
        "quick price checker",
        "price check",
        "item code price check",
        "stock",
        "lookup",
        "barcode",
        "part number",
        "item code",
        "sku",
        "shelf location",
        "where is part",
        "cost"
      ],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Click 'Quick Price Checker' in the navigation menu or visit /staff/pricecheck.",
        },
        {
          stepNumber: 2,
          actionVerb: "Scan",
          instruction: "Scan the product barcode directly, or type the part number / item code or part name.",
        },
        {
          stepNumber: 3,
          actionVerb: "Review",
          instruction: "Review retail price, wholesale tier price, shelf & box location (Aisle/Rack/Shelf), and live quantity on hand.",
        },
      ],
      alerts: [
        {
          type: "tip",
          title: "Answering Customer Questions",
          message: "Use this screen whenever a customer asks 'How much is this?' or 'Do you have more in stock?' without clearing your register cart.",
        },
      ],
    },
    {
      id: "cashier-history",
      title: "Daily Register History & Past Receipts",
      routePath: "/staff/history",
      routeLabel: "View Register History",
      summary: "Search today's past sales by receipt number, reprint customer receipts, and review payment methods.",
      tags: [
        "receipt",
        "history",
        "reprint",
        "past sales",
        "purchase history",
        "register shift log",
        "transactions",
        "register history",
        "past receipts",
        "refund",
        "duplicate receipt"
      ],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Click 'Receipt History' in the navigation bar (/staff/history).",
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
          instruction: "Click 'Print Receipt' to generate an authorized duplicate receipt copy.",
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
      title: "End-of-Day Cash Drawer Count",
      summary: "Step-by-step procedures for counting cash bills and coins, verifying drawer balance against computer records, and safe drops.",
      tags: [
        "drawer count",
        "drawer balancing",
        "balancing",
        "cash difference",
        "missing cash",
        "extra money",
        "change money",
        "float",
        "cash float",
        "change fund",
        "starting drawer money",
        "reconciliation",
        "discrepancy",
        "safe drop",
        "cash drop",
        "cash skim",
        "register close",
        "shift end"
      ],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Count",
          instruction: "Count and separate the starting drawer money (e.g. ₱2,000 baseline) from today's collected customer cash.",
        },
        {
          stepNumber: 2,
          actionVerb: "Count",
          instruction: "Count remaining cash bills and coins by denomination (₱1000, ₱500, ₱100, ₱50, ₱20, and coins).",
        },
        {
          stepNumber: 3,
          actionVerb: "Review",
          instruction: "Compare the counted total against the register summary 'Total Cash Collected'. Note any cash difference.",
        },
        {
          stepNumber: 4,
          actionVerb: "Inspect",
          instruction: "Safe Drop: Transfer large excess bills into the store safe turnover envelope and deliver to Store Administrator.",
        },
      ],
      alerts: [
        {
          type: "important",
          title: "Safe Drop Protocol",
          message: "Transfer excess large cash bills to the store safe during busy hours to keep drawer cash low for security.",
        },
        {
          type: "caution",
          title: "Cash Difference",
          message: "Any cash discrepancy over ₱50 between counted cash and computer sales records must be reported immediately.",
        },
      ],
    },
    {
      id: "cashier-paper",
      title: "Replace Receipt Paper Roll",
      routePath: "/staff/pos",
      routeLabel: "Open Cash Register",
      summary: "How to open the receipt printer, load a fresh 80mm receipt paper roll, and test the paper feed.",
      tags: [
        "receipt paper",
        "receipt paper roll",
        "thermal paper",
        "thermal paper roll",
        "thermal",
        "paper roll",
        "printer",
        "paper jam",
        "roll",
        "change paper"
      ],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Click open the receipt printer cover lever on the top or side of the printer.",
        },
        {
          stepNumber: 2,
          actionVerb: "Select",
          instruction: "Remove the empty plastic core and drop in a new 80mm receipt paper roll, ensuring paper feeds from underneath.",
        },
        {
          stepNumber: 3,
          actionVerb: "Verify",
          instruction: "Pull out approximately 1 inch of receipt paper past the tear cutter, then firmly close the cover until it clicks shut.",
        },
        {
          stepNumber: 4,
          actionVerb: "Print",
          instruction: "Verify paper feed by pressing the paper feed button or printing a test receipt from Daily Register History.",
        },
      ],
      alerts: [
        {
          type: "tip",
          title: "Heat-Sensitive Paper Side",
          message: "Scratch the paper lightly with a fingernail; the side that produces a dark mark is the heat-sensitive side and must face the print head.",
        },
      ],
    },
  ],
  faqs: [
    {
      id: "c-faq-1",
      question: "What should I do if a barcode is scratched or cannot be scanned?",
      answer:
        "Type the Part Number / Item Code printed below the barcode directly into the search bar, or search by part name (e.g. 'Honda Click Drive Belt'). If still unfound, use the 'Quick Price Checker' to look up the item.",
      relatedProcedureId: "cashier-pos",
    },
    {
      id: "c-faq-2",
      question: "What if a customer changes their mind midway through payment?",
      answer:
        "Click the 'Cancel' button or press the Escape key on the Cash Tender window. To remove a single item, click the trash icon next to that item (Remove Item). To cancel the entire transaction, click 'Clear Cart' (Cancel Entire Sale).",
      relatedProcedureId: "cashier-pos",
    },
    {
      id: "c-faq-3",
      question: "What should I do if the receipt printer runs out of paper?",
      answer:
        "Replace the roll with standard 80mm receipt paper (thermal paper roll), making sure the paper feeds from underneath the roll. Once the cover clicks shut, go to Daily Register History (/staff/history) and click 'Print Receipt' for the latest sale.",
      relatedProcedureId: "cashier-paper",
    },
    {
      id: "c-faq-4",
      question: "What payment methods are supported and how is change calculated?",
      answer:
        "The cash register currently operates as a cash-only terminal. In the Cash Tender window, click a quick denomination button (₱100, ₱200, ₱500, ₱1,000, or Exact) or type the cash received. The system calculates the exact change due and unlocks the receipt printer upon confirmation.",
      relatedProcedureId: "cashier-pos",
    },
    {
      id: "c-faq-5",
      question: "What is 'Starting Drawer Money' and why do we separate it?",
      answer:
        "Starting drawer money (also called cash float or change fund) is the base money provided in the drawer at shift start so you can give change to customers paying with large bills. It is not part of today's sales and must be kept separate during your end-of-day count.",
      relatedProcedureId: "cashier-drawer",
    },
    {
      id: "c-faq-6",
      question: "What is a 'Safe Drop' and when should I do it?",
      answer:
        "A safe drop (sometimes called a 'cash skim') is moving large amounts of cash from your drawer into the store's locked safe during your shift. When your drawer accumulates excess cash (like multiple ₱1,000 bills), moving them to the safe reduces theft risk.",
      relatedProcedureId: "cashier-drawer",
    },
    {
      id: "c-faq-7",
      question: "Why does the Cash Register show 'Active Shift Required'?",
      answer:
        "Cashiers must be clocked into an active shift before ringing up sales. Navigate to Time Clock (/staff/clock), select your profile, and enter your 4-digit PIN to clock in. The register will immediately unlock.",
      relatedProcedureId: "cashier-clock",
    },
    {
      id: "c-faq-8",
      question: "How do I pair my smartphone as a barcode scanner?",
      answer:
        "Click the 'Pair Mobile Scanner' button at the top of the Cash Register or Quick Price Checker. Scan the displayed QR code or enter the 6-digit session pairing code on your mobile phone browser to use its camera as a fast 2D barcode scanner.",
      relatedProcedureId: "cashier-pos",
    },
    {
      id: "c-faq-9",
      question: "When do I need a Manager PIN override at checkout?",
      answer:
        "A Manager Override is automatically required if applying a custom discount greater than 20% or special price overrides. Tap 'Request Manager Override' and have an administrator or supervisor enter their 4-digit PIN.",
      relatedProcedureId: "cashier-pos",
    },
    {
      id: "c-faq-10",
      question: "How do I record sales for VIP or Fleet Account customers?",
      answer:
        "Click 'Customer Details' before proceeding to payment. Select VIP or Fleet Account (or leave as Walk-in) and enter the customer's name and contact number for warranty records and account tracking.",
      relatedProcedureId: "cashier-pos",
    },
    {
      id: "c-faq-11",
      question: "How can I check an item's price without clearing the active customer's cart?",
      answer:
        "Open 'Quick Price Checker' (/staff/pricecheck) in the navigation menu. You can scan or search any item to check its price, wholesale tier, and shelf location without disrupting or clearing your ongoing register cart.",
      relatedProcedureId: "cashier-pricecheck",
    },
    {
      id: "c-faq-12",
      question: "Can I reprint a receipt from an earlier sale today?",
      answer:
        "Yes. Open Receipt History (/staff/history), locate the transaction by receipt number or time, and click 'Print Receipt'. Reprinted receipts will display an official [REPRINT] watermark.",
      relatedProcedureId: "cashier-history",
    },
  ],
  cheatSheetSections: [
    {
      id: "c-cs-1",
      heading: "Counter Quick Keys & Shortcuts",
      keyPoints: [
        "F1 / Barcode: Immediate focus on product scan input",
        "F9 / F12: Jump straight to Cash Tender screen",
        "Enter / F12: Confirm cash payment and print receipt",
        "ESC: Dismiss active modals (Cancel / Close)",
        "+ / -: Increment or decrement item quantity in cart",
      ],
      alert: "Never leave register unattended without locking screen or clocking out.",
    },
    {
      id: "c-cs-2",
      heading: "Counter Payment Policy",
      keyPoints: [
        "Cash Tender: Announce amount received ('Out of 1,000 pesos') before opening drawer.",
        "Quick Denominations: Click ₱100, ₱200, ₱500, or ₱1,000 buttons for fast tender entry.",
        "Change Due: Verify computed change on screen and count bills facing the customer before handing over.",
      ],
    },
    {
      id: "c-cs-3",
      heading: "End-of-Shift Routine",
      keyPoints: [
        "1. Clock out on Time Clock (/staff/clock).",
        "2. Separate ₱2,000 starting drawer money from daily revenue.",
        "3. Bundle currency by denomination facing upright.",
        "4. Safe Drop: Hand turnover pouch with large bills to Store Administrator.",
      ],
    },
  ],
};

export const MANUAL_MECHANIC: RoleManualData = {
  role: "mechanic",
  title: "Mechanic & Workshop Manual",
  roleBadge: "Workshop & Repair Operations",
  roleMission:
    "Inspect motorcycles, diagnose mechanical issues, open and complete repair jobs, attach parts used from stock, check motorcycle compatibility, and ensure road-tested customer safety.",
  quickstartSummary:
    "Operational guide for workshop mechanics: clocking in, managing repair jobs, checking motorcycle compatibility in MotoMatcher, and requisitioning parts used for repairs.",
  cheatSheetTitle: "Mechanic Workstation & Repair Quick-Reference Guide",
  onboardingTasks: [
    {
      id: "m-onb-1",
      title: "Clock In on Workshop Terminal",
      description: "Log into Time Clock (/staff/clock) with your technician PIN to activate your workstation availability.",
      estimatedMinutes: 2,
    },
    {
      id: "m-onb-2",
      title: "Inspect Active Repair Jobs",
      description: "Visit /staff/work-orders to see today's pending motorcycle repair jobs and customer complaints.",
      estimatedMinutes: 3,
    },
    {
      id: "m-onb-3",
      title: "Test Check What Fits",
      description: "Open /staff/compat, select 'Yamaha -> NMAX 155 -> 2024' to understand compatibility filtering.",
      estimatedMinutes: 3,
    },
    {
      id: "m-onb-4",
      title: "Find Parts & Shelf Location in Stockroom",
      description: "Use /staff/search to find shelf & box locations for common maintenance items (engine oils, spark plugs, brake pads).",
      estimatedMinutes: 2,
    },
  ],
  procedures: [
    {
      id: "mechanic-clock",
      title: "Time Clock",
      routePath: "/staff/clock",
      routeLabel: "Go to Time Clock",
      summary: "How to clock in when starting workshop shifts and clock out upon finishing daily repair work.",
      tags: ["time clock", "clock in", "clock out", "shift", "attendance", "mechanic", "pin", "hours", "punch clock"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Open Time Clock (/staff/clock) on the workshop workstation tablet or counter terminal.",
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
          instruction: "Click 'Time In' to register your active workstation availability.",
        },
      ],
      alerts: [
        {
          type: "tip",
          title: "Workstation Availability",
          message: "Clocking in updates the live executive dashboard showing active mechanic workstations available for customer jobs.",
        },
      ],
    },
    {
      id: "mechanic-work-orders",
      title: "Repair Jobs Lifecycle",
      routePath: "/staff/work-orders",
      routeLabel: "Open Repair Jobs",
      summary: "Complete repair job lifecycle: customer intake, mechanic workstation inspection, parts used for repair, service fees, and customer handover.",
      tags: [
        "repair jobs",
        "repair job",
        "work orders",
        "work order",
        "work order queue",
        "ro",
        "job order",
        "fix bike",
        "mechanic",
        "repairs",
        "service",
        "service bay",
        "mechanic workstation",
        "motorcycle",
        "parts used for this repair",
        "parts allocation",
        "service fee",
        "labor cost",
        "labor rate"
      ],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Click 'New Repair Job' to intake an incoming motorcycle.",
          detail: "Record Plate Number, Make/Model, Odometer reading, and the customer's reported symptoms.",
        },
        {
          stepNumber: 2,
          actionVerb: "Inspect",
          instruction: "Inspect the vehicle at your mechanic workstation and update status from 'Pending Inspection' to 'In Progress'.",
        },
        {
          stepNumber: 3,
          actionVerb: "Select",
          instruction: "Attach parts used for this repair from inventory to the repair ticket.",
          detail: "Search by part name or scan barcode. This automatically deducts stock and bills the ticket.",
        },
        {
          stepNumber: 4,
          actionVerb: "Enter",
          instruction: "Log flat-rate service fees (labor costs, e.g. 'Carburetor Cleaning', 'Brake Pad Replacement', 'Oil Change').",
        },
        {
          stepNumber: 5,
          actionVerb: "Review",
          instruction: "Test-drive and inspect safety items, then click 'Mark Completed' to send ticket to Cashier for customer payment.",
        },
      ],
      alerts: [
        {
          type: "important",
          title: "Parts Used for Repair",
          message: "Always attach parts used for this repair to the ticket before physically mounting them on the motorcycle to keep warehouse stock balanced.",
        },
        {
          type: "caution",
          title: "Completion Lock",
          message: "Do not mark a repair job complete if additional parts are still pending from the stockroom.",
        },
      ],
    },
    {
      id: "mechanic-compat",
      title: "Check What Fits",
      routePath: "/staff/compat",
      routeLabel: "Check Compatibility",
      summary: "Filter by Motorcycle Brand -> Model -> Year to confirm exact part compatibility before opening parts packaging.",
      tags: [
        "compatibility",
        "what fits",
        "check what fits",
        "fitment",
        "model fitment search",
        "motomatcher",
        "honda",
        "yamaha",
        "suzuki",
        "kawasaki",
        "parts match",
        "bike model"
      ],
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
          message: "Compatibility search displays side-by-side spec comparisons so you can advise customers on performance and durability.",
        },
      ],
    },
    {
      id: "mechanic-search",
      title: "Find Parts & Shelf Location in Stockroom",
      routePath: "/staff/search",
      routeLabel: "Find Parts",
      summary: "How to check available stock quantities, shelf numbers, and box locations for motorcycle maintenance parts.",
      tags: [
        "find parts",
        "shelf location",
        "box location",
        "shelf & box location",
        "bin location",
        "bin",
        "stock & shelf finder",
        "stock",
        "locator",
        "where is part",
        "inventory"
      ],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Enter",
          instruction: "Type part name, specification, or part number / item code into the search field.",
        },
        {
          stepNumber: 2,
          actionVerb: "Review",
          instruction: "Locate the shelf & box badge (e.g. 'Aisle B - Rack 2 - Shelf 3 - Box 14').",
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
          message: "If stock is below warning level (amber indicator), notify the Inventory Clerk before opening the final unit.",
        },
      ],
    },
  ],
  faqs: [
    {
      id: "m-faq-1",
      question: "What if MotoMatcher shows universal fitment for a part?",
      answer:
        "Universal compatibility parts (e.g. standard 10W-40 4T engine oil, NGK spark plugs, valve stems) fit multiple models. Always double-check thread pitch and engine oil capacity in the motorcycle service manual.",
      relatedProcedureId: "mechanic-compat",
    },
    {
      id: "m-faq-2",
      question: "What if a customer requests additional repairs midway through an ongoing job?",
      answer:
        "Open the active repair job, click 'Add Service Fee' or 'Attach Parts', and record the new items. Contact the customer to obtain verbal or written consent before installing parts that exceed the initial estimate.",
      relatedProcedureId: "mechanic-work-orders",
    },
    {
      id: "m-faq-3",
      question: "What if a brand new replacement part is defective out of the box?",
      answer:
        "Do not install it. Hand the part back to the Inventory Clerk with the packaging, who will log it under 'Report Damaged Item' and issue a replacement from stock.",
      relatedProcedureId: "mechanic-work-orders",
    },
    {
      id: "m-faq-4",
      question: "How is labor cost billed to the customer?",
      answer:
        "Service fees are predefined in the system schedule (flat rate or hourly). When you select the service name in the repair job, the standard service fee is automatically added to the customer's checkout balance.",
      relatedProcedureId: "mechanic-work-orders",
    },
    {
      id: "m-faq-5",
      question: "How does a repair job move through the workshop queue?",
      answer:
        "Jobs start in 'Queued'. When you begin work, transition the job to 'In Progress'. If waiting on parts, switch to 'Pending Parts'. When mechanical repairs finish, move to 'Quality Check' for inspection, and mark 'Completed' so the Cashier can ring up final payment.",
      relatedProcedureId: "mechanic-work-orders",
    },
    {
      id: "m-faq-6",
      question: "How do I verify if a part fits a customer's specific motorcycle model?",
      answer:
        "Use MotoMatcher in the repair job or Parts Catalog. Select the motorcycle Make, Model, and Year to instantly filter replacement parts verified for that specific bike.",
      relatedProcedureId: "mechanic-compat",
    },
  ],
  cheatSheetSections: [
    {
      id: "m-cs-1",
      heading: "Repair Job Status Checklist",
      keyPoints: [
        "1. Intake: Record Plate #, Make/Model, Odometer, Customer Complaint.",
        "2. Diagnosis: Inspect motorcycle, check compatibility in MotoMatcher.",
        "3. In Progress: Log service fees & attach parts used for this repair.",
        "4. Quality Check: Test drive, check brakes/lights/fluids.",
        "5. Complete: Mark Complete -> Cashier prints final bill at Cash Register.",
      ],
      alert: "Never release motorcycle keys to customer without Cash Register checkout confirmation.",
    },
    {
      id: "m-cs-2",
      heading: "Common Fluid Capacities",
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
  roleBadge: "Stockroom & Warehouse Operations",
  roleMission:
    "Manage stockroom inventory, receive deliveries from suppliers, check part numbers and item codes, verify shelf & box locations, monitor low stock warning levels, and correct stock counts.",
  quickstartSummary:
    "Complete stockroom guide: receiving supplier shipments, registering part numbers and item codes, tagging shelf & box locations, monitoring low stock warnings, and cycle counts.",
  cheatSheetTitle: "Stockroom & Shelf Location Quick-Reference Guide",
  onboardingTasks: [
    {
      id: "i-onb-1",
      title: "Clock into Shift",
      description: "Log into Time Clock (/staff/clock) with your inventory clerk PIN to activate your shift. Active shift time-in is required before checking prices, pairing phone scanners, or adjusting stock counts.",
      estimatedMinutes: 2,
    },
    {
      id: "i-onb-2",
      title: "Inspect Low Stock Warning Levels",
      description: "Open /admin/inventory or Find Parts to inspect items flagged with amber/red reorder warnings.",
      estimatedMinutes: 3,
    },
    {
      id: "i-onb-3",
      title: "Verify Barcode Test Scan",
      description: "Pair your mobile phone camera scanner on Quick Price Checker (/staff/pricecheck) or Find Parts (/staff/search) to scan a shelf item and confirm shelf label matches system price.",
      estimatedMinutes: 3,
    },
    {
      id: "i-onb-4",
      title: "Review Receiving & Inbound Inspection Area",
      description: "Familiarize yourself with the inbound staging bench and stock quarantine area for damaged items.",
      estimatedMinutes: 2,
    },
  ],
  procedures: [
    {
      id: "inventory-clock",
      title: "Time Clock",
      routePath: "/staff/clock",
      routeLabel: "Go to Time Clock",
      summary: "How to clock in when starting stockroom shifts, record break periods, and clock out when warehouse duties conclude.",
      tags: ["time clock", "clock in", "clock out", "shift", "attendance", "inventory clerk", "warehouse", "pin", "hours", "punch clock"],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Open Time Clock (/staff/clock) in the staff navigation menu.",
          detail: "Locate the digital time display showing current terminal time.",
        },
        {
          stepNumber: 2,
          actionVerb: "Select",
          instruction: "Select your inventory clerk profile from the active staff roster.",
        },
        {
          stepNumber: 3,
          actionVerb: "Enter",
          instruction: "Enter your confidential 4-digit PIN on the terminal keypad.",
          detail: "Never share your PIN with anyone.",
        },
        {
          stepNumber: 4,
          actionVerb: "Click",
          instruction: "Click 'Time In' to activate your shift before adjusting stock or pairing phone barcode scanners.",
        },
      ],
      alerts: [
        {
          type: "important",
          title: "Attendance Requirement",
          message: "You must be clocked into an active shift before the Price Checker, Stock Adjustment, or Mobile Phone Scanner tools can be used.",
        },
        {
          type: "tip",
          title: "Warehouse Mobile Scanner",
          message: "Once timed in, use the 'Pair Phone Scanner' button on Price Checker (/staff/pricecheck) or Find Parts (/staff/search) to pair your smartphone camera for rapid barcode scanning across warehouse racks.",
        },
      ],
    },
    {
      id: "inventory-receiving",
      title: "Receiving Stock & Inbound Deliveries",
      summary: "Step-by-step receiving: matching supplier invoices against physical shipments, counting boxes, checking barcodes, and moving items to shelf and box locations.",
      tags: [
        "receiving",
        "inbound",
        "supplier",
        "delivery",
        "invoice",
        "batch",
        "box count",
        "damaged items",
        "incoming stock"
      ],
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
          instruction: "Move verified stock from the staging area to assigned warehouse shelf & box locations.",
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
      title: "Parts Catalog & Shelf / Box Location Tagging",
      routePath: "/admin/inventory",
      routeLabel: "Go to Parts Catalog",
      summary: "How to register new parts, assign Part Numbers and Item Codes, scan barcodes, and set physical aisle, shelf, and box locations.",
      tags: [
        "catalog",
        "part number",
        "item code",
        "sku",
        "part number / item code (sku)",
        "barcode",
        "shelf location",
        "box location",
        "shelf & box location",
        "bin location",
        "bin",
        "product"
      ],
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
          instruction: "Scan manufacturer barcode into Barcode field (or allow system to generate internal Part Number / Item Code).",
        },
        {
          stepNumber: 4,
          actionVerb: "Enter",
          instruction: "Input Aisle, Rack, Shelf, and Box coordinates (e.g. 'Aisle C, Rack 1, Shelf 4, Box 08').",
        },
        {
          stepNumber: 5,
          actionVerb: "Review",
          instruction: "Review Cost Price, Markup percentage, and Low Stock Warning Level before saving.",
        },
      ],
      alerts: [
        {
          type: "caution",
          title: "Unique Part Numbers",
          message: "The system enforces unique Part Numbers. Never reuse an existing code for a different part revision.",
        },
      ],
    },
    {
      id: "inventory-reorder",
      title: "Low Stock Warnings & Reorder Levels",
      routePath: "/admin/inventory",
      routeLabel: "Inspect Low Stock",
      summary: "How to monitor inventory falling below minimum safety quantities and generate replenishment purchase lists.",
      tags: [
        "reorder",
        "low stock",
        "low stock warning level",
        "reorder threshold",
        "par level",
        "when to reorder",
        "replenishment",
        "supplier",
        "order parts"
      ],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "In the Parts Catalog (/admin/inventory), click the 'Low Stock' filter tab.",
        },
        {
          stepNumber: 2,
          actionVerb: "Review",
          instruction: "Review parts where on-hand quantity is less than or equal to the Low Stock Warning Level.",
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
          message: "Factor in supplier delivery lead time: fast-moving parts like brake pads should reorder at 10 units minimum.",
        },
      ],
    },
    {
      id: "inventory-tags",
      title: "Barcode Verification & Shelf Tagging",
      routePath: "/staff/pricecheck",
      routeLabel: "Verify Shelf Barcode",
      summary: "How to scan barcodes on stockroom shelves and ensure retail shelf tags match active system pricing.",
      tags: [
        "barcode",
        "tags",
        "shelf sticker",
        "label",
        "pricecheck",
        "quick price checker",
        "shelf"
      ],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Scan",
          instruction: "Pair your smartphone scanner via 'Pair Phone Scanner' or use a handheld tablet on /staff/pricecheck to scan physical shelf tags.",
        },
        {
          stepNumber: 2,
          actionVerb: "Verify",
          instruction: "Ensure the displayed description, Part Number, and retail price match the physical shelf label exactly.",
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
          title: "Attendance Requirement",
          message: "You must be clocked into an active shift on the Punch Clock before the Price Checker will allow item lookups or phone scanner pairing.",
        },
        {
          type: "important",
          title: "Price Integrity",
          message: "Customers must never be charged a higher price at Cash Register than what is visibly printed on the retail shelf tag.",
        },
      ],
    },
    {
      id: "inventory-audits",
      title: "Physical Stock Count Audits & Correcting Discrepancies",
      summary: "How to conduct physical stock counts, compare physical counts against computer records, and report damaged items or count differences.",
      tags: [
        "audit",
        "count",
        "physical stock count",
        "correct stock count",
        "report damaged item",
        "damaged item",
        "shrinkage",
        "variance",
        "inventory",
        "reconciliation",
        "count discrepancy"
      ],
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
          instruction: "Compare the physical count against the on-hand quantity recorded in SWIFT.",
        },
        {
          stepNumber: 4,
          actionVerb: "Enter",
          instruction: "If a discrepancy exists, recount. If confirmed, log an adjustment: 'Report Damaged Item', 'Shrinkage', or 'Correct Stock Count'.",
        },
      ],
      alerts: [
        {
          type: "important",
          title: "Active Shift Required",
          message: "You must be clocked into an active shift on the Punch Clock before physical stock adjustments can be committed. All adjustments write an immutable record with your staff ID.",
        },
        {
          type: "caution",
          title: "Activity History",
          message: "All stock adjustments write an immutable record with your staff ID and timestamp to Activity History (/admin/logs).",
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
      relatedProcedureId: "inventory-receiving",
    },
    {
      id: "i-faq-2",
      question: "What if a replacement part arrives without a barcode?",
      answer:
        "Open Parts Catalog (/admin/inventory), find the item by Part Number or Item Code, and print an internal SWIFT barcode label to affix directly to the unit's box before shelving.",
      relatedProcedureId: "inventory-tags",
    },
    {
      id: "i-faq-3",
      question: "How frequently should cyclical inventory counts be conducted?",
      answer:
        "High-value parts (helmets, carburetors, exhausts) are audited bi-weekly. General fast-moving hardware (plugs, pads, oils) should be cycle-counted once a month.",
      relatedProcedureId: "inventory-audits",
    },
    {
      id: "i-faq-4",
      question: "How do I log parts returned by a customer or workshop technician?",
      answer:
        "Inspect the part to ensure seals and packaging are intact. If resalable, perform a 'Return to Stock' adjustment. If damaged or opened, log under 'Report Damaged Item' for supplier credit.",
      relatedProcedureId: "inventory-audits",
    },
    {
      id: "i-faq-5",
      question: "Why does Quick Price Check or Product Search say 'Active Shift Required'?",
      answer:
        "Inventory clerks must have an active shift clocked in before performing price checks or searching stock. Open Time Clock (/staff/clock) and enter your 4-digit PIN to clock in.",
      relatedProcedureId: "inventory-clock",
    },
    {
      id: "i-faq-6",
      question: "How do I pair a smartphone scanner for wireless shelf counts?",
      answer:
        "Click 'Pair Mobile Scanner' on the Price Check or Product Search screen, scan the QR code with your smartphone camera, or enter the 6-digit session pairing code to scan box barcodes wirelessly in the aisles.",
      relatedProcedureId: "inventory-catalog",
    },
    {
      id: "i-faq-7",
      question: "What does an amber low-stock indicator badge mean in the catalog?",
      answer:
        "An amber warning badge indicates the item's on-hand quantity has dropped below its configured minimum reorder point (par level). Review the item under Reorder Stock to schedule a purchase order.",
      relatedProcedureId: "inventory-reorder",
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
      heading: "Warehouse Shelf & Box Coordinate System",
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
  title: "All-in-One Manager Manual",
  roleBadge: "Executive Governance & Master Hub",
  roleMission:
    "Oversee storewide operations, configure system settings, manage staff accounts and permissions, supervise workshop and inventory performance, analyze business profits, and review activity history.",
  quickstartSummary:
    "Executive manual: managing employee accounts, tracking real-time attendance, configuring service fees and markup rules, inspecting activity history, and supervising operational staff manuals.",
  cheatSheetTitle: "Store Administrator Governance Quick-Reference Guide",
  onboardingTasks: [
    {
      id: "a-onb-1",
      title: "Review Active Staff Roster & Roles",
      description: "Navigate to Staff Roles & Access Permissions (/admin/users) to confirm active cashiers, mechanics, and clerks.",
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
      title: "Review Service Fees & Pricing Rules",
      description: "Visit /admin/rates to confirm shop service fees and global markup percentages.",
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
      title: "Staff Roles & Access Permissions",
      routePath: "/admin/users",
      routeLabel: "Go to Staff Management",
      summary: "Create staff accounts, assign operational roles, configure permissions, and reset staff PINs or passwords.",
      tags: [
        "staff",
        "users",
        "staff roles",
        "roles",
        "permissions",
        "rbac",
        "role-based access control",
        "pin",
        "credentials"
      ],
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
          instruction: "Configure granular permissions (e.g., Cash Register Access, Repair Jobs Access, Stock Adjustment, Manual Pricing Override).",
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
      tags: ["attendance", "timesheet", "overtime", "clock", "time clock", "bi-monthly payroll", "payroll"],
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
      title: "Service Fees & Pricing Markup Rules",
      routePath: "/admin/rates",
      routeLabel: "Configure Rates & Markup",
      summary: "Configure workshop service fees, set flat rates for common repairs, and adjust global retail markup percentages.",
      tags: [
        "service fee",
        "service fee (labor cost)",
        "labor cost",
        "labor rate",
        "rates",
        "labor",
        "pricing",
        "markup",
        "flat rate",
        "repairs"
      ],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Navigate to Pricing & Service Fees (/admin/rates).",
        },
        {
          stepNumber: 2,
          actionVerb: "Enter",
          instruction: "Set default workshop hourly benchmark service fee (e.g. ₱350.00 / hour).",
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
          message: "Updated service flat rates and markup percentages immediately reflect in new cash register carts and repair jobs.",
        },
      ],
    },
    {
      id: "admin-reports",
      title: "Business Reports & Financial Analytics",
      routePath: "/admin/reports",
      routeLabel: "View Reports & Analytics",
      summary: "Analyze daily/monthly sales totals, profit margins, top-selling parts, mechanic labor revenue, and export accounting data.",
      tags: ["reports", "analytics", "pnl", "revenue", "cogs", "accounting", "export", "sales totals", "profit margin"],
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
      title: "Activity History",
      routePath: "/admin/logs",
      routeLabel: "Inspect Activity History",
      summary: "Review security events, inventory overrides, price changes, manager elevations, and discount approvals.",
      tags: [
        "activity history",
        "who did what & when",
        "who did what",
        "audit trail",
        "audit log",
        "security",
        "logs",
        "forensic",
        "overrides",
        "elevation"
      ],
      steps: [
        {
          stepNumber: 1,
          actionVerb: "Click",
          instruction: "Navigate to Activity History (/admin/logs).",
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
          message: "All activity history entries are append-only and cannot be edited or deleted by any user or administrator.",
        },
      ],
    },
  ],
  faqs: [
    {
      id: "a-faq-1",
      question: "How do I perform an emergency Manager PIN elevation at a cashier register?",
      answer:
        "When a cashier requests an override (e.g. for a custom discount or price change), tap 'Manager Elevation', enter your Admin PIN, and confirm the authorization. The action is logged to Activity History (/admin/logs) automatically.",
      relatedProcedureId: "admin-users",
    },
    {
      id: "a-faq-2",
      question: "How do I export sales data for external tax filing?",
      answer:
        "Navigate to Reports & Analytics (/admin/reports), select the relevant month or quarter, and click 'Export Accounting CSV'. The file includes receipt numbers, tax totals, itemized sales, and payment types.",
      relatedProcedureId: "admin-reports",
    },
    {
      id: "a-faq-3",
      question: "What should I do if an employee resigns or loses their access card?",
      answer:
        "Immediately visit Staff Roles & Access Permissions (/admin/users), click on the employee profile, and toggle status to 'Inactive'. This revokes all active terminal sessions and invalidates their PIN instantly.",
      relatedProcedureId: "admin-users",
    },
    {
      id: "a-faq-4",
      question: "How do I audit live staff attendance and shift hours?",
      answer:
        "Visit Staff Attendance (/admin/attendance) to view live employee shift status (Clocked In, On Break, Clocked Out), inspect shift durations, and review attendance logs.",
      relatedProcedureId: "admin-attendance",
    },
    {
      id: "a-faq-5",
      question: "Can an administrator edit or delete records in Activity History?",
      answer:
        "No. All system logs in Activity History (/admin/logs)—including pricing changes, manager overrides, and stock audits—are strictly append-only and cannot be altered or removed.",
      relatedProcedureId: "admin-logs",
    },
  ],
  cheatSheetSections: [
    {
      id: "a-cs-1",
      heading: "Administrative Daily Checklist",
      keyPoints: [
        "Morning: Confirm all opening staff clocked in on /admin/attendance.",
        "Midday: Inspect active Workshop Repair Jobs turnaround time.",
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
        "3. Review Activity History weekly for excessive discount overrides.",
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
