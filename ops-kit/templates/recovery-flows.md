# Abandoned-Cart / Unpaid-Order Recovery Sequence (3 Touches)

Cross-check `SKU_Catalog` (`Stock_Status = OK`) before queuing any reminder.

### Touch 1 — Friction Check (1–2 Hours After Quote)
> "Hey [Name], quick check—did anything look off with the total for **[Item]** (`[Order_ID]`)? If you need delivery to [Area] or want to swap options, I can adjust it here."

### Touch 2 — Reservation Reminder (24 Hours Later)
> "Hi [Name], your **[Item]** reservation is still on hold for today at **₦[Amount]**. Once you send payment, just drop the transfer ref/session ID here and we’ll queue it for dispatch."

### Touch 3 — Final Closeout (48–72 Hours Later)
> "Last note on **[Order_ID]**—we’re releasing unpaid holds tonight as stock moves. If you still want **[Item]**, reply **HOLD** before [Time]—otherwise no worries at all."
