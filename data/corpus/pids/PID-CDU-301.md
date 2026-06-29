# P&ID — Atmospheric Column & Overhead (Sheet PID-CDU-301)

**Drawing No:** MPL-CDU1-PID-301 | **Rev:** 9 | **Date:** 2024-09-03
**Title:** Atmospheric Distillation Column C-301, Relief & Overhead System
**Unit:** CDU-1 | **Sheet 3 of 3**

> Digitised representation of P&ID sheet PID-CDU-301.

## Equipment on this sheet
| Tag | Description | Notes |
|---|---|---|
| C-301 | Atmospheric distillation column (42 trays) | Protected by V-201 |
| V-201 | Pressure safety valve on C-301 overhead | Set 3.85 barg |
| E-201 | Column overhead condenser | To reflux drum |
| V-101 | Overhead reflux drum | Feeds reflux pumps |
| P-201A | Reflux pump A | Running |
| P-201B | Reflux pump B | Standby |

## Line list
| Line No | From | To | Service | Size |
|---|---|---|---|---|
| 6"-RV-3001 | C-301 overhead nozzle N3 | V-201 inlet | Vapour to PSV | 6 in |
| 8"-RV-3002 | V-201 outlet | Flare header | PSV discharge | 8 in |
| 24"-OV-3010 | C-301 overhead | E-201 inlet | Overhead vapour | 24 in |
| 12"-OV-3011 | E-201 outlet | V-101 | Condensate | 12 in |
| 6"-RF-3020 | V-101 | P-201A/B suction | Reflux | 6 in |
| 4"-RF-3021 | P-201A/B discharge | C-301 top tray | Reflux return | 4 in |

## Instrument list
| Tag | Type | Location | Function |
|---|---|---|---|
| PT-3001 | Pressure transmitter | C-301 overhead | Column pressure control |
| PAH-3001 | Pressure alarm, high | C-301 overhead | High-pressure alarm |
| TI-3002 | Temperature | C-301 top | Top temperature |
| LT-3010 | Level transmitter | V-101 | Reflux drum level |

## Relief device data (V-201)
| Attribute | Value |
|---|---|
| Service | Overpressure protection, column C-301 |
| Set pressure | 3.85 barg |
| Orifice | Q (API 526) |
| Inlet × Outlet | 6 in × 8 in |
| Discharge to | Flare header |
| Statutory test interval | 24 months (pop test + certification) |

## Schematic (textual)
```
                 6"-RV-3001        8"-RV-3002
   C-301 ───(N3)────────> V-201 ──────────────> FLARE
     │  [PT-3001/PAH-3001]   (PSV set 3.85 barg)
     │
     └──24"-OV-3010──> E-201 ──12"-OV-3011──> V-101 ──6"-RF-3020──> P-201A/B ──4"-RF-3021──> C-301 (top)
                                              [LT-3010]
```

## Cross-references
Equipment: C-301, V-201, E-201, V-101, P-201A, P-201B. Related procedures: SOP-OP-003. Related history: INSP-PSV-2023-021, WO-2024-0501, INC-2022-002. Regulatory: OISD-STD-132 (pressure relief device inspection), Factory Act pressure-vessel examination.
