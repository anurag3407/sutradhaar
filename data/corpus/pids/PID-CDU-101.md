# P&ID — Crude Charge System (Sheet PID-CDU-101)

**Drawing No:** MPL-CDU1-PID-101 | **Rev:** 8 | **Date:** 2024-07-11
**Title:** Crude Charge & Preheat — TK-401 to Charge Heater Inlet
**Unit:** CDU-1 | **Sheet 1 of 3**

> Digitised representation of P&ID sheet PID-CDU-101. Equipment, lines and instruments transcribed from the drawing (this is the structured output a P&ID parser should produce from the engineering drawing).

## Equipment on this sheet
| Tag | Description | Notes |
|---|---|---|
| TK-401 | Crude storage tank (floating roof, 30,000 m³) | Suction source |
| P-101A | Crude charge pump A | Running pump |
| P-101B | Crude charge pump B | Installed standby |
| E-101 | Crude/Kerosene preheat exchanger | Crude on shell side |

## Line list
| Line No | From | To | Service | Size | Spec |
|---|---|---|---|---|---|
| 10"-CR-1001 | TK-401 | P-101A/B common suction header | Crude (suction) | 10 in | A1A |
| 8"-CR-1002 | P-101A discharge | Preheat header | Crude (discharge) | 8 in | A1B |
| 8"-CR-1003 | P-101B discharge | Preheat header | Crude (discharge) | 8 in | A1B |
| 8"-CR-1004 | Preheat header | E-101 shell inlet | Crude | 8 in | A1B |
| 8"-CR-1005 | E-101 shell outlet | E-102 inlet (PID-CDU-201) | Crude (preheated) | 8 in | A1B |

## Instrument list
| Tag | Type | Location | Function |
|---|---|---|---|
| PT-1011 | Pressure transmitter | P-101A/B common suction | Low-suction trip input |
| PSLL-1011 | Pressure switch, low-low | Suction header | Trips running pump on low suction |
| FT-1021 | Flow transmitter | Crude charge discharge | Charge flow indication/control |
| PI-1031 | Pressure gauge | P-101A discharge | Local discharge pressure |
| VT-1041 | Vibration transmitter | P-101A bearing housing (DE) | Vibration monitoring/alarm |
| TI-1051 | Temperature gauge | E-101 crude outlet | Preheat outlet temperature |

## Schematic (textual)
```
 TK-401 ──10"-CR-1001──┬──> P-101A ──8"-CR-1002──┐
        (crude)        │     [VT-1041 vibration]  ├──8"-CR-1004──> E-101 ──8"-CR-1005──> (to E-102, PID-CDU-201)
                       └──> P-101B ──8"-CR-1003──┘                (shell: crude / tube: kerosene)
   [PT-1011 / PSLL-1011 on common suction]   [FT-1021 on discharge]
```

## Interlock / protection notes
- **PSLL-1011** trips the running crude charge pump on low suction pressure (set 0.3 barg). This is the primary cause of P-101A "trips" during tank changeover when suction is briefly starved.
- Pump changeover (A↔B) is governed by **SOP-OP-014**.
- Mechanical seal flush is API Plan 11 (recirculation from discharge to seal).

## Cross-references
Equipment: TK-401, P-101A, P-101B, E-101. Related procedures: SOP-OP-014. Related history: WO-2023-1187, WO-2024-0312, WO-2025-0042, INSP-VIB-2025-009, NM-2019-014.
