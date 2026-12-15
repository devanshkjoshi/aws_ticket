/**
 * Generates a copy-paste ready Google Apps Script for a connected Google Form.
 * Supports both real-time onFormSubmit triggers and manual/scheduled full sync retries.
 */
export function generateGoogleAppsScriptSnippet(params: {
  webhookUrl: string;
  googleFormId: string;
  webhookSecret: string;
}): string {
  const { webhookUrl, googleFormId, webhookSecret } = params;

  return `/**
 * AWS Student Builder Group – LJIET Chapter
 * Google Forms -> Centralized Registration Sync Script
 *
 * Setup:
 * 1. Open your Google Form -> Three dots (⋮) -> Script editor
 * 2. Paste this code and save
 * 3. Run setupTrigger() once and authorize permissions
 * 4. Optional: Run syncAllResponses() anytime to backfill missed responses safely
 */

var CONFIG = {
  WEBHOOK_URL: "${webhookUrl}",
  GOOGLE_FORM_ID: "${googleFormId}",
  WEBHOOK_SECRET: "${webhookSecret}"
};

function setupTrigger() {
  var form = FormApp.getActiveForm();
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "onFormSubmit") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger("onFormSubmit").forForm(form).onFormSubmit().create();
  Logger.log("Trigger installed for Form ID: " + form.getId());
}

function onFormSubmit(e) {
  if (!e || !e.response) return;
  var payload = {
    googleFormId: CONFIG.GOOGLE_FORM_ID || FormApp.getActiveForm().getId(),
    syncType: "WEBHOOK",
    submissions: [serializeResponse(e.response)]
  };
  postWithRetry(payload);
}

function syncAllResponses() {
  var form = FormApp.getActiveForm();
  var responses = form.getResponses();
  var batch = [];
  for (var i = 0; i < responses.length; i++) {
    batch.push(serializeResponse(responses[i]));
    if (batch.length === 50 || i === responses.length - 1) {
      postWithRetry({
        googleFormId: CONFIG.GOOGLE_FORM_ID || form.getId(),
        syncType: "MANUAL_SYNC",
        submissions: batch
      });
      batch = [];
    }
  }
  Logger.log("Synced " + responses.length + " total responses.");
}

function serializeResponse(formResponse) {
  var itemResponses = formResponse.getItemResponses();
  var answers = {};
  for (var i = 0; i < itemResponses.length; i++) {
    var ir = itemResponses[i];
    var val = ir.getResponse();
    // Google Forms FILE_UPLOAD questions return Drive file IDs; convert them to Drive links automatically
    if (ir.getItem().getType() === FormApp.ItemType.FILE_UPLOAD) {
      var ids = Array.isArray(val) ? val : (val ? [val] : []);
      val = ids.map(function(id) {
        var s = String(id || "").trim();
        return s && s.indexOf("http") !== 0 ? "https://drive.google.com/open?id=" + s : s;
      }).filter(Boolean);
    }
    answers[ir.getItem().getTitle()] = val;
  }
  var respondentEmail = formResponse.getRespondentEmail();
  if (respondentEmail && !answers["Email Address"] && !answers["Email"]) {
    answers["Email Address"] = respondentEmail;
  }
  return {
    responseId: formResponse.getId(),
    submittedAt: formResponse.getTimestamp().toISOString(),
    answers: answers
  };
}

function postWithRetry(payload) {
  var rawBody = JSON.stringify(payload);
  var sigBytes = Utilities.computeHmacSha256Signature(rawBody, CONFIG.WEBHOOK_SECRET);
  var sigHex = sigBytes.map(function(b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");

  var options = {
    method: "post",
    contentType: "application/json",
    headers: {
      "x-webhook-secret": CONFIG.WEBHOOK_SECRET,
      "x-webhook-signature": "sha256=" + sigHex
    },
    payload: rawBody,
    muteHttpExceptions: true
  };

  for (var attempt = 1; attempt <= 3; attempt++) {
    var res = UrlFetchApp.fetch(CONFIG.WEBHOOK_URL, options);
    var code = res.getResponseCode();
    if (code >= 200 && code < 300) {
      Logger.log("Sync OK (" + code + "): " + res.getContentText());
      return;
    }
    Utilities.sleep(attempt * 1500);
  }
  throw new Error("Failed to sync form responses after 3 attempts.");
}
`;
}

/**
 * Generates a copy-paste ready Google Apps Script to install inside a Google Sheet
 * (Extensions -> Apps Script). Works even when the Google Sheet is private!
 */
export function generateGoogleSheetAppsScriptSnippet(params: {
  webhookUrl: string;
  spreadsheetId: string;
  sheetGid?: string | null;
  webhookSecret: string;
}): string {
  const { webhookUrl, spreadsheetId, sheetGid = "721793727", webhookSecret } = params;

  return `/**
 * AWS Student Builder Group – LJIET Chapter
 * Google Sheet (Form Responses) -> Automatic Registration Sync
 *
 * Setup (takes 1 minute):
 * 1. Open your Google Sheet -> Extensions -> Apps Script
 * 2. Paste this code and Save (Ctrl+S)
 * 3. Select "setupSheetTrigger" at the top and click Run (authorize permissions once)
 * 4. Optional: Run "syncAllSheetRows" once to import all existing rows in the sheet
 */

var CONFIG = {
  WEBHOOK_URL: "${webhookUrl}",
  GOOGLE_FORM_ID: "${spreadsheetId}",
  SHEET_GID: "${sheetGid || ""}",
  WEBHOOK_SECRET: "${webhookSecret}"
};

function setupSheetTrigger() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "onSheetFormSubmit") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger("onSheetFormSubmit").forSpreadsheet(ss).onFormSubmit().create();
  Logger.log("Real-time onFormSubmit trigger installed for Sheet: " + ss.getId());
}

function getTargetSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (CONFIG.SHEET_GID) {
    var sheets = ss.getSheets();
    for (var i = 0; i < sheets.length; i++) {
      if (String(sheets[i].getSheetId()) === String(CONFIG.SHEET_GID)) {
        return sheets[i];
      }
    }
  }
  return ss.getSheets()[0];
}

function onSheetFormSubmit(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = (e && e.range) ? e.range.getSheet() : getTargetSheet_();
  var rowNum = (e && e.range) ? e.range.getRow() : sheet.getLastRow();
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var rowValues = sheet.getRange(rowNum, 1, 1, sheet.getLastColumn()).getValues()[0];

  var answers = {};
  var submittedAt = new Date().toISOString();
  for (var c = 0; c < headers.length; c++) {
    var header = String(headers[c] || "").trim();
    if (!header) continue;
    var val = rowValues[c];
    if (val instanceof Date) {
      if (/timestamp/i.test(header)) submittedAt = val.toISOString();
      val = val.toISOString();
    }
    answers[header] = val === null || val === undefined ? "" : String(val).trim();
  }

  // Fallback to namedValues if range values were empty
  if (e && e.namedValues) {
    for (var key in e.namedValues) {
      if (!answers[key] && e.namedValues[key] && e.namedValues[key].length > 0) {
        answers[key] = String(e.namedValues[key][0] || "").trim();
      }
    }
  }

  var payload = {
    googleFormId: CONFIG.GOOGLE_FORM_ID || ss.getId(),
    syncType: "WEBHOOK",
    submissions: [
      {
        responseId: "sheet_" + sheet.getSheetId() + "_row_" + rowNum,
        submittedAt: submittedAt,
        answers: answers
      }
    ]
  };
  postSheetWithRetry_(payload);
}

function syncAllSheetRows() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getTargetSheet_();
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) {
    Logger.log("No data rows found.");
    return;
  }

  var allData = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = allData[0];
  var batch = [];

  for (var r = 1; r < allData.length; r++) {
    var rowValues = allData[r];
    var answers = {};
    var hasAny = false;
    var submittedAt = new Date().toISOString();

    for (var c = 0; c < headers.length; c++) {
      var header = String(headers[c] || "").trim();
      if (!header) continue;
      var val = rowValues[c];
      if (val instanceof Date) {
        if (/timestamp/i.test(header)) submittedAt = val.toISOString();
        val = val.toISOString();
      }
      var strVal = val === null || val === undefined ? "" : String(val).trim();
      if (strVal) hasAny = true;
      answers[header] = strVal;
    }

    if (hasAny) {
      batch.push({
        responseId: "sheet_" + sheet.getSheetId() + "_row_" + (r + 1),
        submittedAt: submittedAt,
        answers: answers
      });
    }

    if (batch.length === 50 || r === allData.length - 1) {
      if (batch.length > 0) {
        postSheetWithRetry_({
          googleFormId: CONFIG.GOOGLE_FORM_ID || ss.getId(),
          syncType: "MANUAL_SYNC",
          submissions: batch
        });
        batch = [];
      }
    }
  }
  Logger.log("Synced all rows from sheet: " + sheet.getName());
}

function postSheetWithRetry_(payload) {
  var rawBody = JSON.stringify(payload);
  var sigBytes = Utilities.computeHmacSha256Signature(rawBody, CONFIG.WEBHOOK_SECRET);
  var sigHex = sigBytes.map(function(b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");

  var options = {
    method: "post",
    contentType: "application/json",
    headers: {
      "x-webhook-secret": CONFIG.WEBHOOK_SECRET,
      "x-webhook-signature": "sha256=" + sigHex
    },
    payload: rawBody,
    muteHttpExceptions: true
  };

  for (var attempt = 1; attempt <= 3; attempt++) {
    var res = UrlFetchApp.fetch(CONFIG.WEBHOOK_URL, options);
    var code = res.getResponseCode();
    if (code >= 200 && code < 300) {
      Logger.log("Sheet sync OK (" + code + "): " + res.getContentText());
      return;
    }
    Utilities.sleep(attempt * 1500);
  }
  throw new Error("Failed to sync Google Sheet rows after 3 attempts.");
}
`;
}
