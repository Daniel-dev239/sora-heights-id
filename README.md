# Sora Heights Reunion ID Card

A static, mobile friendly ID card lookup site backed by a Google Apps Script web app. The frontend uses plain HTML, CSS, and JavaScript, with QRCode.js and html2canvas loaded from CDNs. No build step is required.

## 1. Create the registration form

1. Create a Google Form for **Sora Heights Reunion**.
2. Add required questions for passport photograph (File upload), full name, registration number, phone number, and email address. Use these labels or update the aliases in `apps-script/Code.gs`.
3. For the file upload question, allow image files and select the maximum file size appropriate for your event. Google requires respondents to sign in to upload a file.
4. In the Form's **Responses** tab, choose **Link to Sheets** and create a response spreadsheet. Note the spreadsheet ID from its URL and the response tab name (usually `Form Responses 1`).
5. Copy the form's responder URL for the website.

## 2. Configure and deploy Apps Script

1. Open the linked response Sheet. Choose **Extensions → Apps Script**.
2. Replace the starter code with `apps-script/Code.gs`.
3. Set `SETTINGS.SHEET_ID` to the ID between `/d/` and `/edit` in the spreadsheet URL. Confirm `SHEET_NAME` matches the response tab exactly.
4. Save the project. In Apps Script, open **Triggers** (clock icon) → **Add Trigger**. Select `onFormSubmit`, event source **From spreadsheet**, event type **On form submit**, then save and authorize it. This flags rows with duplicate registration numbers or emails in red and adds a note; duplicates are rejected by the lookup endpoint.
5. Choose **Deploy → New deployment → Web app**. Set **Execute as** to your account and **Who has access** to **Anyone**, then deploy and authorize access to Sheets and Drive. Copy the deployed URL ending in `/exec`.
6. When you change server code later, use **Deploy → Manage deployments → Edit** to publish a new version.

The web app must be accessible to anyone with the URL for browser lookups. The participant's email is checked by the endpoint. Restrict access to the response spreadsheet and collect only information needed for the event. The script makes uploaded photos viewable to anyone with a link so they can appear on the card; this is needed for the requested public card image and can expose the photo to people who obtain its URL.

Apps Script `ContentService` returns JSON but does not allow custom CORS response headers. Its web app redirect is usable by browser `fetch` when deployed with **Anyone** access. If your organization blocks that cross-origin request, host a small same-origin proxy or use JSONP (not recommended for private participant data); don't put private participant records in a public static JSON file.

## 3. Configure the website

At the top of `script.js`, edit the single `CONFIG` object:

```js
const CONFIG = Object.freeze({
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec",
  GOOGLE_FORM_URL: "https://docs.google.com/forms/d/e/YOUR_FORM_ID/viewform",
  PROGRAM_DATE: "INSERT DATE HERE",
  PROGRAM_NAME: "SORA HEIGHTS REUNION",
  DEMO_MODE: false
});
```

Keep `DEMO_MODE: true` to preview with the built-in examples (`SHR-2026-001` / `amara@example.com` and `SHR-2026-002` / `tunde@example.com`). Switch it to `false` to use the live Apps Script endpoint. Replace `assets/logo.png` with your logo. Adjust the palette in the `:root` CSS variables in `style.css`.

## 4. Run and publish

For a quick demo, open `index.html` in a browser while online (the QR and image export libraries load from CDNs). Some browsers restrict fonts or local file features; a local static server is a more representative check. From the project folder, for example:

```sh
python -m http.server 8000
```

Then visit `http://localhost:8000`. Static hosting works on Netlify, Vercel, or GitHub Pages: publish the project root, keeping `index.html`, `style.css`, `script.js`, `assets/`, and `apps-script/` at those paths. No secret key is placed in the frontend; the Apps Script URL is public, so the email check is an identity confirmation rather than strong authentication.

## Notes

- The QR code encodes the program name and registration number as JSON so event staff can scan and verify the ID.
- Card downloads are 3× PNG exports. The photo is fetched with CORS enabled; Google Drive thumbnails are used by the server. A silhouette is displayed when the participant has no usable photo.
- Form-submit duplicate detection flags duplicates for organizers. The endpoint also refuses to return a registration number if it appears more than once.
- The web app expects the standard Google Forms file upload cell containing a Drive URL or file ID. If your form uses a different response header, add its wording to `SETTINGS.HEADERS`.
