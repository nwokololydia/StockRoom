LOGICVEDA TECHNOLOGIES
STOCK CONTROL SYSTEM
Design Document – Release 1.1 (Client Feedback Revision)
Project: StockRoom | Client: Kovai Build Mart, Coimbatore

Document detail	Value
Document title	Stock Control System – Design Document
Project code	StockRoom
Client	Kovai Build Mart, Coimbatore
Prepared by	LogicVeda Technologies – Project Team
Revision	1.1 – Updated using client review comments
Date	11 December 2026
Status	Revised draft – pending client confirmation of open commercial/operational parameters
Reference BRD	LV/DEL/BRD/2026-116, Version 1.0, issued 24 November 2026

Confidential – For the project team and authorised client reviewers only.


Document Control
Version	Date	Description	Status
1.0	01 December 2026	Initial design baseline	Superseded by this revision
1.1	11 December 2026	Added client feedback: steel weighbridge receipt, piece-wise issue at standard weight, monthly rolling margin approval workflow, tolerance proposal, and expanded site-wise reports	Revised draft

Contents
1. Project Overview
2. Business Background and Problem Statement
3. Project Objectives
4. Scope of the System
5. Users, Roles and Permissions
6. Technology Architecture
7. Functional Modules
8. Item Master and Unit Conversion
9. Receiving and Steel Weighbridge Process
10. Inventory Issue and Steel Piece-wise Issue
11. Weight Tolerance and Validation Rules
12. Transfers and Yard Transfer Note
13. Inventory Ledger, Counts and Adjustments
14. Cutting, Offcuts and Stock Grading
15. Seconds and Scrap Statement
16. Monthly Rolling Margin Write-off and Approval
17. Data Migration, Security and Backup
18. Reports, Acceptance Criteria and Open Decisions


1. Project Overview
StockRoom is a web-based stock control system for Kovai Build Mart. It is intended to provide a central view of inventory across three showrooms and two stock yards, while preserving site-level permissions and a complete transaction history.
The system will manage item master data, units and conversions, purchase orders, receipts, steel weighbridge details, stock issues, transfers, physical counts, adjustments, cutting, offcuts, seconds and scrap. It will also provide the two required printed documents: Yard Transfer Note and Seconds and Scrap Statement.
2. Business Background and Problem Statement
Kovai Build Mart operates showrooms at Gandhipuram, Saibaba Colony and Singanallur, and stock yards at Ukkadam and Kalapatti. The current process uses an accounting package and separate yard spreadsheets. Differences arise from inconsistent units, unrecorded offcuts, unrecorded damaged stock and manual stock adjustments.
The design therefore treats every stock change as a traceable transaction. Quantities must remain consistent when users work in pieces, bundles, kilograms, metres, boxes or other configured units.
3. Project Objectives
Provide one consolidated stock view for all five sites.
Allow authorised users to receive, transfer and issue stock using configured units while preserving base-unit accuracy.
Record who performed each stock transaction, the site, time, quantity, transaction type and reason.
Maintain steel stock in both pieces and weight, including weighbridge receipt details and piece-wise issue at approved standard weight.
Record usable offcuts, seconds and scrap separately so that non-good stock is not available for ordinary showroom issue.
Load the supplied 6,512-row item file with a row-level migration report and without duplicate records on repeat loading.
4. Scope of the System
Included: site and user administration; item master and unit conversions; purchase orders; receiving; weighbridge data entry; inter-site transfers; stock requests; stock counts and approved adjustments; cutting and offcuts; grading; seconds/scrap reports; one-time item/opening-stock migration; backup and restore demonstration.
Excluded from Release 1.0: customer order management, billing, customer credit, truck scheduling, delivery charges, supplier payments and direct integration with the third-party weighbridge. Delivery slip references may be entered manually when stock is issued.
5. Users, Roles and Permissions
Each person has an individual login, one role and access to one or more assigned sites. Users may view stock across all sites but may perform actions only at their authorised sites. Server-side authorisation is mandatory.
6. Technology Architecture
Frontend: React 18 with TypeScript. Backend: Node.js 22 with TypeScript using Express or NestJS. Database: PostgreSQL with Prisma. Supporting services: Redis, BullMQ and Socket.io. Containerisation and local orchestration: Docker and Docker Compose. CI: GitHub Actions. Hosting target: Render.
The application is organised as a browser client, API/service layer, relational database, background job queue and real-time notification channel. The API validates permissions and business rules before any transaction is committed.
7. Functional Modules
Organisation and Site Management: manage company, yards, showrooms, site status and user-to-site assignments.
User and Role Management: administrator, yard supervisor, purchase, showroom manager, showroom staff and read-only viewer.
Item Master: item name, category, brand, grade/size, HSN code, base unit, alternate units, conversion factors and standard steel weight references.
Purchase Orders and Receiving: create PO lines and accept one or more partial deliveries, without exceeding ordered quantity.
Inventory Ledger: append-only stock movements with running balances by item and site.
Transfers: dispatch, in-transit visibility and destination receipt with actual received quantity.
Counts and Adjustments: blind count entry, review, approval and reason-coded adjustment.
Cutting and Grading: cut pieces, offcuts, seconds and scrap handling.
Reports: stock by site, stock card, transfer note, seconds/scrap statement, migration report and audit trail.
8. Item Master and Unit Conversion
Each item has one base unit. Alternate units are configured with a directionally explicit conversion factor. Stock is stored in the base unit to three decimal places; converted quantities may be displayed rounded but must not be stored rounded.
Steel items must maintain both piece count and weight. The approved standard weight per metre is to be supplied by the Purchase Manager by brand and diameter. For a piece-wise steel issue, the system calculates the issue weight using the approved standard weight and configured length. The approved master data, not a guessed generic value, controls the calculation.
Standard lengths are 12 m for TMT bars and 6 m for pipes unless the item master specifies otherwise. A discontinued item remains in history and cannot be newly selected for routine transactions.
9. Receiving and Steel Weighbridge Process
Receiving is performed against an approved purchase order. Partial deliveries are allowed, but cumulative received quantity must not exceed the ordered quantity.
For goods received by weight, the user records the weighbridge slip number, gross weight, tare weight and net weight. Net weight is the quantity taken into stock. The system records invoice weight separately for comparison.
For steel received by bundle/weight, the receiving record also captures the piece count. The system stores both the received piece count and net weight so the ledger can preserve both measures.
The weighbridge is external and is not integrated. Values are entered manually from the slip. The slip reference and receiving user are retained for audit.
10. Inventory Issue and Steel Piece-wise Issue
An issue reduces stock against a manually entered delivery slip number. Customer billing and order management remain outside this release.
For steel issued by piece, the system uses the approved standard weight per metre, item length and piece count to calculate the stock weight reduction. The transaction records the number of pieces, applicable standard weight reference and calculated weight.
Where issue is requested by kilogram, the entered weight is reduced from the weight balance and the corresponding piece balance must be handled according to the agreed conversion/stock-control rule. If a reliable piece equivalent cannot be determined, the transaction must request the required piece data or be held for authorised resolution; the system must not silently invent a piece count.
Stock cannot become negative. Concurrent issues must be protected by database transactions/locking or equivalent concurrency control so accepted entries are not lost.
11. Weight Tolerance and Validation Rules
Proposed/confirmed receipt tolerance: 0.5% of invoice weight. This value is stated in the BRD business rules and was agreed on 23 November 2026. If the difference between net weighbridge weight and invoice weight exceeds 0.5%, the system flags the receipt for the Purchase Manager.
Calculation: variance percentage = |net weight − invoice weight| / invoice weight × 100. The system must retain the original invoice weight, gross weight, tare weight, net weight and calculated variance.
Example: for an invoice weight of 1,000 kg, the 0.5% tolerance equals 5 kg. A variance above 5 kg is flagged; the system does not silently alter the entered values.
Transfer rule: a steel truck-transfer weight difference above 0.5% between dispatch and destination receipt requires a Yard Supervisor note before the transfer can be closed.
Client feedback asks for a proposed weight tolerance figure in this section. This revision uses the BRD-approved 0.5% receipt tolerance. If the client intends a separate tolerance for piece-wise issue or another steel process, that separate value remains to be confirmed.

12. Transfers and Yard Transfer Note
Transfers follow two stages: dispatch by the sending site and receipt by the destination site. While the truck is travelling, the quantity is shown as in transit and is not available at either site.
The destination records the actual quantity received. A shortfall requires a reason and remains visible until resolved. A transfer cannot be received more than once.
The A4 Yard Transfer Note includes note number, date, from site, to site, truck number, driver, item, unit, quantity, steel piece count, steel weight, weighbridge slip number where weighed, loaded-by details and receiver signature space.
Client feedback specifically requires piece count and weight on the yard transfer note. Both fields are therefore mandatory for steel transfer lines; non-steel lines use the applicable item unit.
## 12A. Company-Scoped Data Model
Each company's records are isolated.
- Company: id, name
- Site: companyId; name unique within a company
- Location: siteId (company is derived from the site); name unique within a site
- StaffRole: companyId; name unique within a company
- Item: companyId, name
- ItemVariant: companyId, itemId, code, name; code unique within a company, and the variant must belong to an item of the same company
- StockMovement (planned): companyId, itemVariantId, locationId, quantity, unit, type, reason, userId, timestamp; append-only
The server takes the company from the signed-in user. A request for another company's record returns "not found".

13. Inventory Ledger, Counts and Adjustments
Every stock change is represented by an immutable transaction. A transaction records item, site, quantity, unit, transaction type, reason, user and timestamp. Corrections are made through reversing/correcting entries; existing ledger entries are not edited or deleted.
Counts can be performed by rack, bay or item group. The person entering the physical count must not see the system quantity during count entry. Sales should continue during a count where operationally possible.
A count difference becomes an adjustment only after approval and a reason is recorded. A difference up to 0.5% of expected quantity may be approved by a Showroom Manager or Yard Supervisor. A larger difference requires an Administrator.
Adjustment reasons are selected from: breakage, wastage in cutting, miscount, found, sample, theft suspected or other. Selecting Other requires a note.
### 13A. Unit Conversion, Offcuts and Grades in the Ledger
- Each movement stores: entered quantity, entered unit, conversion factor used, and quantity in the item's base unit (3 decimals). Balances are summed only in the base unit.
- Steel movements also store piece count and weight (pieces x length x approved standard weight per metre). Bundles are converted to pieces using the item's configured pieces per bundle.
- A kg issue without a reliable piece equivalent is held for authorised resolution.
- Balances are kept by item, site and grade (good, seconds, scrap), and by length for offcuts.
- Cutting posts linked entries: the original bar goes out, the issued length is recorded, and the remainder comes in as its own offcut stock with length and yard location.
- A remainder below 1 m (TMT) or 0.5 m (pipes) is posted as scrap.
- Damaged stock is regraded with two linked entries: out of good, into seconds or scrap, with a reason and approval where required.
- Example: a 12 m bar cut for 9 m leaves a 3 m good offcut. Cut for 11.5 m, the 0.5 m remainder is scrap.
14. Cutting, Offcuts and Stock Grading
Cutting a bar or pipe records the pieces issued and the remaining offcut length. An offcut is stock with item, length and yard location, and can be searched by minimum required length.
Minimum usable offcut is 1 m for TMT bars and 0.5 m for pipes. A shorter remainder is automatically classified as scrap. Standard length is 12 m for TMT bars and 6 m for pipes unless the item master says otherwise.
Stock grade is good, seconds or scrap. Only good stock is available to showrooms. Seconds are valued at 50% of cost and scrap at nil until Accounts decides otherwise. Cost is retained per receipt.
Regrading from good to seconds or scrap requires a reason. Regrading more than 20 boxes, 100 kg or Rs. 10,000 at cost in one entry requires Administrator approval.
15. Seconds and Scrap Statement
The system generates a site-wise Seconds and Scrap Statement for Accounts and the auditor. The report includes site, category, item, grade, quantity, unit, cost value, reason and approved by, with totals by site.
Client feedback confirms that the required statement is by site. The report must allow a selected reporting date/period and show seconds and scrap separately. It must not present seconds or scrap as available good stock to a showroom.
Valuation follows the BRD rule: seconds at 50% of cost and scrap at nil until Accounts provides a revised decision. The report should retain receipt-level cost traceability.
16. Monthly Rolling Margin Write-off and Approval
Client feedback requests a monthly rolling margin write-off with Mr. Narayanan's approval. This revision adds a controlled approval workflow, but does not invent a margin percentage, calculation formula, threshold or accounting treatment because these values are not stated in the BRD or client feedback.
Proposed workflow: (1) system prepares a monthly review summary using the agreed steel stock/weight records; (2) authorised Purchase/Accounts user reviews the proposed variance/write-off; (3) the proposal is submitted to Mr. Narayanan (Purchase Manager) for approval; (4) only after approval does the system post a separate, traceable adjustment/write-off entry; (5) the ledger retains period, supporting calculation, reason, approver, approval timestamp and reference.
Until the client confirms the calculation basis, eligible stock categories, rounding method and approval threshold, the system must keep this function as a draft/pending-configuration process and must not automatically write off stock.
17. Data Migration, Security and Backup
The supplied Excel file contains 6,512 rows and opening quantities for five sites. Each row must be reported as loaded as-is, loaded with a documented correction, or excluded with a reason. Re-running the same import must not create duplicates.
Data-cleaning rules must address inconsistent category names, brand spellings, UOM abbreviations, unclear conversion direction, missing HSN codes, blank/zero rates, negative quantities and yard quantities whose units may be kilograms or bundles. A quantity with an unverified unit must not be loaded as reliable stock until resolved.
Each company’s records are isolated. A request for another company’s record returns not found. Passwords are stored using a secure one-way password hash. Access checks are enforced by the server, not only by the user interface.
Backups and restoration procedures are implemented. A database restoration test is demonstrated before release. The system uses one currency and one time zone and is designed for up to 60 concurrent users.
18. Reports, Acceptance Criteria and Open Decisions
Required reports: stock by item and site (including in-transit), item/site stock card, Yard Transfer Note, Seconds and Scrap Statement by site, count/adjustment history, steel receipt variance report, monthly rolling margin approval register and data-load row report.
Acceptance tests include: company data isolation; seconds and scrap never available as showroom good stock; 50 simultaneous entries on one item preserve correct stock; receipt of 2 tonnes of 12 mm bar followed by issue by piece and kilogram and cutting three bars leaves piece and weight balances in agreement with offcuts retained; over-receipt is rejected; transfer cannot be received twice; repeat item-file loading produces the same result and a row report totalling 6,512; seconds/scrap statement matches a hand count; large count differences cannot be approved by a showroom manager; backup restoration is demonstrated.
Client review comments: Sections 17 and 18 were stated to be acceptable. The yard transfer note must show piece count and weight, and the seconds/scrap statement must be available by site. Steel receipt weighbridge weight, piece-wise issue at standard weight and monthly rolling margin write-off with Mr. Narayanan's approval have been added in this revision.
**Status of open decisions: all PENDING client confirmation**
- (a) Standard weight per metre: PENDING
- (b) Steel transfer weight without a weighbridge: PENDING
- (c) Rolling margin formula and treatment: PENDING
- (d) Separate piece-wise issue tolerance: PENDING
- (e) Additional approvers: PENDING
Open decisions requiring written client confirmation: (a) standard weight per metre by brand and diameter and whether actual or standard weight governs where they differ; (b) how steel transfer weight is confirmed at a site without a weighbridge; (c) the monthly rolling margin formula, eligible transactions, period cut-off and accounting treatment; (d) whether a tolerance separate from the 0.5% receipt tolerance is required for piece-wise issue; (e) whether the proposed rolling margin workflow requires one or more additional approvers.

Appendix A – Key Business Rules Reference
Rule	Design treatment
Base unit precision	Store base-unit stock to three decimal places; round only for display.
Standard lengths	TMT bars: 12 m; pipes: 6 m unless item-specific length differs.
Minimum offcut	TMT: 1 m; pipes: 0.5 m; shorter remainder becomes scrap.
Seconds/scrap valuation	Seconds: 50% of cost; scrap: nil until Accounts decides otherwise.
Steel transfer variance	Above 0.5% requires Yard Supervisor note before closure.
Count approval	Up to 0.5%: Showroom Manager/Yard Supervisor; above: Administrator.
Regrading approval	More than 20 boxes, 100 kg or Rs. 10,000 at cost: Administrator.
Receipt tolerance	0.5% of invoice weight; above tolerance flagged for Purchase Manager.
Adjustment reasons	Breakage, wastage in cutting, miscount, found, sample, theft suspected, other (note required).
Deletion	No deletion; items, users and sites are made inactive.

Appendix B – Important API Contracts
Method and endpoint	Purpose
POST /api/v1/auth/login	Sign in
GET /api/v1/products?search=	Item search
GET /api/v1/stock?productId=	Stock by site, including in-transit
POST /api/v1/receipts	Receive against a PO line
POST /api/v1/transfers	Dispatch a transfer
POST /api/v1/transfers/{id}/receive	Receive a transfer
POST /api/v1/counts	Create a count
POST /api/v1/counts/{id}/approve	Approve a count adjustment
GET /api/v1/health	Health check

Appendix C – Client Approval
This document is a revised design proposal. Items marked as open decisions must be confirmed by the client before the related automatic calculation or write-off is enabled.
For Kovai Build Mart	For LogicVeda Technologies
Name: Karthik Subramaniam	Name: Team Lead, Project Team
Designation: General Manager	Designation: Team Lead
Signature: __________________________	Signature: __________________________
Date: ______________________________	Date: ______________________________

## Approval Record
Sections 12A, 13 and 13A approved in writing by Karthik Subramaniam (client) on 16 December 2026. Section 18 items (a) to (e) and the count approval tiers remain pending.
