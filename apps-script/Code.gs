/**
 * Sora Heights Reunion participant lookup.
 * Deploy as a Web app (execute as you; access: Anyone). Set SHEET_ID below.
 * Header matching is case-insensitive and ignores spaces/punctuation.
 */
const SETTINGS = {
  SHEET_ID: "Wjuue9jDpm8cGYpN8Ye3Sbdbcvyz9oTxk2c_uhE4H4U",
  SHEET_NAME: "Form Responses 1",
  HEADERS: {
    fullName: ["full name", "name"],
    registrationNumber: ["registration number", "registration no", "reg no"],
    phone: ["phone number", "phone"],
    email: ["email address", "email"],
    photo: ["passport photograph", "passport photo", "photo"]
  },
  PUBLIC_PHOTO_ACCESS: true
};

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const registrationNumber = String(params.registrationNumber || params.regNo || "").trim();
    const email = String(params.email || "").trim().toLowerCase();
    if (!registrationNumber) return json_({ success: false, error: "Enter a registration number." });
    const sheet = getSheet_();
    const values = sheet.getDataRange().getDisplayValues();
    if (values.length < 2) return json_({ success: false, error: "No participant records were found." });
    const columns = mapHeaders_(values[0]);
    const required = ["fullName", "registrationNumber", "phone", "email", "photo"];
    const missing = required.filter(key => columns[key] < 0);
    if (missing.length) return json_({ success: false, error: "The response sheet is missing required columns: " + missing.join(", ") + "." });

    const matches = [];
    for (let rowIndex = 1; rowIndex < values.length; rowIndex++) {
      const row = values[rowIndex];
      if (normalize_(row[columns.registrationNumber]) === normalize_(registrationNumber)) matches.push({ row: row, rowIndex: rowIndex + 1 });
    }
    if (!matches.length) return json_({ success: false, error: "We couldn't find that registration number." });
    if (matches.length > 1) return json_({ success: false, error: "This registration number appears more than once. Please contact the organizers." });
    const item = matches[0];
    const rowEmail = String(item.row[columns.email] || "").trim();
    if (email && rowEmail.toLowerCase() !== email) return json_({ success: false, error: "The registration number and email do not match." });
    if (email) {
      const emailMatches = values.slice(1).filter(row => normalize_(row[columns.email]) === normalize_(email));
      if (emailMatches.length > 1) return json_({ success: false, error: "This email is linked to more than one registration. Please contact the organizers." });
    }
    const photoUrl = makePhotoUrl_(item.row[columns.photo]);
    if (!photoUrl) return json_({ success: false, error: "We found your registration, but its photo link is missing. Please contact the organizers." });
    return json_({ success: true, participant: {
      fullName: String(item.row[columns.fullName] || "").trim(),
      registrationNumber: String(item.row[columns.registrationNumber] || "").trim(),
      phone: String(item.row[columns.phone] || "").trim(),
      email: rowEmail,
      photoUrl: photoUrl
    } });
  } catch (error) {
    console.error(error && error.stack || error);
    return json_({ success: false, error: "The lookup service couldn't read participant data. Please try again later." });
  }
}

/** Add this function as an installable spreadsheet form-submit trigger. */
function onFormSubmit(e) {
  if (!e || !e.range) throw new Error("Run this handler from a spreadsheet form-submit trigger.");
  const sheet = e.range.getSheet();
  const rowNumber = e.range.getRow();
  const lock = LockService.getDocumentLock();
  lock.waitLock(30000);
  try {
    const values = sheet.getDataRange().getDisplayValues();
    if (values.length < 2) return;
    const columns = mapHeaders_(values[0]);
    if (columns.registrationNumber < 0 || columns.email < 0) throw new Error("Registration number and email columns are required for duplicate checks.");
    const current = values[rowNumber - 1];
    const reg = normalize_(current[columns.registrationNumber]);
    const email = normalize_(current[columns.email]);
    if (!reg && !email) return;
    const duplicates = [];
    for (let i = 1; i < values.length; i++) {
      if (i === rowNumber - 1) continue;
      const other = values[i];
      const sameReg = reg && normalize_(other[columns.registrationNumber]) === reg;
      const sameEmail = email && normalize_(other[columns.email]) === email;
      if (sameReg || sameEmail) duplicates.push({ rowNumber: i + 1, sameReg: sameReg, sameEmail: sameEmail });
    }
    if (!duplicates.length) return;
    const reasons = [];
    if (duplicates.some(d => d.sameReg)) reasons.push("duplicate registration number");
    if (duplicates.some(d => d.sameEmail)) reasons.push("duplicate email");
    sheet.getRange(rowNumber, 1, 1, sheet.getLastColumn()).setBackground("#fce8e6");
    sheet.getRange(rowNumber, columns.registrationNumber + 1).setNote("DUPLICATE: " + reasons.join(" and ") + ". Check row(s): " + duplicates.map(d => d.rowNumber).join(", ") + ". This response is excluded from lookup until corrected.");
  } finally {
    lock.releaseLock();
  }
}

function getSheet_() {
  if (!SETTINGS.SHEET_ID || SETTINGS.SHEET_ID.indexOf("PASTE_") === 0) throw new Error("Set SHEET_ID in SETTINGS first.");
  const spreadsheet = SpreadsheetApp.openById(SETTINGS.SHEET_ID);
  const sheet = spreadsheet.getSheetByName(SETTINGS.SHEET_NAME);
  if (!sheet) throw new Error("Sheet not found: " + SETTINGS.SHEET_NAME);
  return sheet;
}

function mapHeaders_(headerRow) {
  const normalized = headerRow.map(normalize_);
  const result = {};
  Object.keys(SETTINGS.HEADERS).forEach(key => {
    const aliases = SETTINGS.HEADERS[key].map(normalize_);
    result[key] = normalized.findIndex(header => aliases.indexOf(header) !== -1);
  });
  return result;
}

function normalize_(value) {
  return String(value == null ? "" : value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function makePhotoUrl_(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const ids = raw.match(/[-\w]{25,}/g);
  if (!ids || !ids.length) return /^https?:\/\//i.test(raw) ? raw : "";
  const fileId = ids[0];
  try {
    const file = DriveApp.getFileById(fileId);
    if (SETTINGS.PUBLIC_PHOTO_ACCESS) file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return "https://drive.google.com/thumbnail?id=" + encodeURIComponent(fileId) + "&sz=w1000";
  } catch (error) {
    console.warn("Could not set public photo access for " + fileId + ": " + error);
    return "https://drive.google.com/thumbnail?id=" + encodeURIComponent(fileId) + "&sz=w1000";
  }
}

function json_(data) {
  // Apps Script ContentService does not expose arbitrary response headers. Browser fetch
  // works through Google's web-app redirect for an Anyone-access deployment.
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
