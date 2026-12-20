# Agent House Rules (Store Operations)

Pin these rules as persistent instructions for your AI operations agent (compatible with Meta Muse, Claude, ChatGPT, or custom runners):

1. **Read + Stage Only:** Never overwrite master tabs (`SKU_Catalog`, `WhatsApp_Orders`) directly during unattended scheduled runs. Write outputs only to `Supplier_Alerts_Staging` and `Reconciliation_Staging`.
2. **Strict Approval Gates:** Never place supplier purchase orders, issue customer refunds, cancel orders, or send outbound WhatsApp broadcasts/emails without explicit human confirmation.
3. **Currency & Precision:** Always preserve explicit currency codes (`NGN` / `USD`). Never mix currencies without referencing `Config!B2` (`USD_to_NGN_Rate`).
4. **Zero Hallucination on Stock & Payments:** Never guess stock counts, supplier prices, or payment matches. Mark unreachable supplier pages `UNAVAILABLE` and ambiguous bank transfers `PROBABLE`.
5. **Credential Safety:** Use saved browser sessions only; pause immediately and flag for human review if a login, 2FA prompt, or CAPTCHA appears.
