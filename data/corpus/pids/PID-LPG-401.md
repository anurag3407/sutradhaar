# P&ID — LPG Storage & Dispatch (Sheet PID-LPG-401)

**Drawing No:** MPL-LPG-PID-401 | **Rev:** 5 | **Date:** 2023-12-19
**Title:** LPG Mounded Storage TK-402, Compressor & Transfer
**Unit:** LPG Storage Area | **Sheet 1 of 1**

> Digitised representation of P&ID sheet PID-LPG-401. PESO-regulated facility (SMPV(U) Rules).

## Equipment on this sheet
| Tag | Description | Notes |
|---|---|---|
| TK-402 | LPG mounded storage vessel (1500 m³, 17.5 barg) | PESO-regulated |
| K-501 | LPG reciprocating compressor | Vapour transfer / recovery |
| P-401A | LPG transfer pump A | Running |
| P-401B | LPG transfer pump B | Standby |

## Line list
| Line No | From | To | Service | Size |
|---|---|---|---|---|
| 8"-LG-4001 | TK-402 liquid outlet | P-401A/B suction | LPG liquid | 8 in |
| 6"-LG-4002 | P-401A/B discharge | Bottling/dispatch | LPG liquid | 6 in |
| 6"-LV-4003 | TK-402 vapour space | K-501 suction | LPG vapour | 6 in |
| 4"-LV-4004 | K-501 discharge | TK-402 / recovery | LPG vapour | 4 in |

## Safety & instrument list
| Tag | Type | Function |
|---|---|---|
| PSV-4011 | Pressure safety valve (×2, TK-402) | Vessel overpressure protection |
| LT-4012 | Level transmitter | TK-402 level |
| LAHH-4013 | Level alarm high-high | Overfill protection |
| GD-4021 | Gas detector (LPG) | Leak detection in storage area |
| TSV-4031 | Thermal safety / fire valve | Isolation on fire |

## Schematic (textual)
```
   TK-402 ──8"-LG-4001──> P-401A/B ──6"-LG-4002──> (bottling/dispatch)
   (LPG, 17.5 barg)          
     │ vapour
     └──6"-LV-4003──> K-501 ──4"-LV-4004──> (back to TK-402 / recovery)
   [PSV-4011 ×2]  [LT-4012/LAHH-4013]  [GD-4021 gas detection]  [TSV-4031 fire valve]
```

## Cross-references
Equipment: TK-402, K-501, P-401A, P-401B. Related history: INSP-TK-2024-003, NM-2021-007. Regulatory: PESO SMPV(U) Rules, OISD-STD-150 (LPG storage), Factory Act.
