# Meghana Petrochemicals Ltd — CDU-1 Plant Overview

**Document No:** MPL-CDU1-OVW-001 | **Rev:** 6 | **Date:** 2026-01-15
**Prepared by:** Process Engineering | **Approved by:** Unit Head, CDU-1

> Synthetic reference document for the Sutradhaar demo corpus. Provides orientation context that ties the equipment register, P&IDs, procedures, work orders, inspections, incidents and regulations together around one coherent plant.

## 1. Purpose & scope
Crude Distillation Unit 1 (CDU-1) is the primary crude fractionation unit at the Meghana Refinery Complex, Odisha. Rated capacity is 3.0 MMTPA (≈60,000 BPSD). The unit receives crude from the tank farm, preheats and heats it, fractionates it in the atmospheric column, and routes products to downstream units and storage. Associated LPG produced across the complex is stored and dispatched from the LPG storage area documented here.

## 2. Process flow (summary)
1. **Crude charge** — Crude is drawn from floating-roof tank **TK-401** by crude charge pump **P-101A** (installed standby **P-101B**) and pushed through the preheat train.
2. **Preheat train** — Shell-and-tube exchangers **E-101** (vs kerosene) and E-102 (vs AGO) recover heat into the crude.
3. **Fired heating** — Charge heater **F-101** raises crude to ~360 °C.
4. **Fractionation** — Atmospheric column **C-301** (42 trays) separates naphtha, kerosene, diesel and reduced crude. Column overpressure protection is provided by relief valve **V-201** (set 3.85 barg).
5. **Overhead** — Vapour is condensed in **E-201** and collected in reflux drum **V-101**; reflux pumps **P-201A/B** return reflux to the column top.
6. **LPG storage & dispatch** — LPG is stored in mounded vessel **TK-402** (PESO-regulated), with vapour handled by compressor **K-501** and liquid transferred by **P-401A/B**.

## 3. Critical equipment (criticality A)
P-101A/B, F-101, C-301, V-201, TK-401, TK-402, K-501, P-401A/B. Criticality A equipment failure can cause unit shutdown, a safety event, or a statutory non-compliance.

## 4. Known problem areas (operational context)
- **P-101A recurring trips & seal issues.** The crude charge pump has a multi-year history of mechanical-seal leaks, elevated vibration linked to bearing wear, and trips on low suction pressure during tank changeover. The engineer who best understood this behaviour, **R. K. Sharma**, retired in April 2025. See work orders WO-2023-1187, WO-2024-0312, WO-2025-0042; vibration report INSP-VIB-2025-009; near-miss NM-2019-014; procedure SOP-OP-014.
- **V-201 relief-valve certification.** The C-301 PSV is on a 24-month statutory test interval (OISD / Factory Act pressure-relief requirements). Tracking of the next due date is a recurring compliance gap — see INSP-PSV-2023-021 and WO-2024-0501.
- **LPG storage (TK-402).** PESO-regulated; subject to SMPV(U) Rules. See inspection INSP-TK-2024-003 and near-miss NM-2021-007.

## 5. Regulatory framework (applicable)
- **OISD** (Oil Industry Safety Directorate) standards — rotating equipment, pressure relief devices, LPG storage.
- **PESO** (Petroleum & Explosives Safety Organisation) — pressurised LPG storage and handling (SMPV(U) Rules / Gas Cylinder Rules).
- **Factory Act, 1948** — pressure vessel and safety obligations; periodic competent-person examination.
- **CPCB / State PCB** — environmental (emissions, effluent) norms.

## 6. Document types in this corpus
P&IDs (line/equipment/instrument lists), OEM manuals, Standard Operating Procedures (SOPs), maintenance work orders, inspection reports, incident & near-miss reports, and paraphrased regulatory excerpts. Each references equipment by the tags in `equipment-register.json`, so the knowledge graph links them automatically.
