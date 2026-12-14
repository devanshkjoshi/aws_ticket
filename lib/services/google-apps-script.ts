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
