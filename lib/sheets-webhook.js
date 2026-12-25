/**
 * Google Apps Script Web App Template (Paste into Extensions -> Apps Script in your Google Sheet)
 * Receives POST payloads from whatsapp-checkout.js (mirrorOrderToSheets) and appends rows
 * directly into the `WhatsApp_Orders` tab.
 */

/*
function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents || '{}');
    var tabName = body.tab || 'WhatsApp_Orders';
    var row = body.row;
    if (!Array.isArray(row) || !row.length) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Missing row array' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(tabName);
    if (!sheet) throw new Error('Tab not found: ' + tabName);

    sheet.appendRow(row);
    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
*/
