/* All website-specific settings live here. */
const CONFIG = Object.freeze({
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbwIHEbTiSGu-6iPRAwt-qZXdplsfi8K5C390wELHHi8Cu7GD0wNF3Tx3TCBOGJB6Cw12A/exec", // Paste the deployed Apps Script /exec URL here.
  GOOGLE_FORM_URL: "https://docs.google.com/forms/d/e/1FAIpQLSeeFJ8uEXVRqpZ6MLzwsB0ZDE08VK6f__GTUvRRqSSiH4qd3g/viewform?usp=publish-editor", // Replace with your registration form.
  PROGRAM_DATE: "15TH - 18TH DECEMBER 2026",
  PROGRAM_NAME: "SORA HEIGHTS REUNION",
  DEMO_MODE: false
});

const DEMO_PARTICIPANTS = {
  "SHR-2026-001": {
    fullName: "Amara Okafor",
    registrationNumber: "SHR-2026-001",
    phone: "+234 801 234 5678",
    email: "amara@example.com",
    photoUrl: ""
  },
  "SHR-2026-002": {
    fullName: "Tunde Williams",
    registrationNumber: "SHR-2026-002",
    phone: "+234 802 345 6789",
    email: "tunde@example.com",
    photoUrl: ""
  }
};

const form = document.getElementById("lookup-form");
const registrationInput = document.getElementById("registration-number");
const emailInput = document.getElementById("email-address");
const lookupButton = document.getElementById("lookup-button");
const statusMessage = document.getElementById("status-message");
const resultSection = document.getElementById("result-section");
const photo = document.getElementById("participant-photo");
const photoFallback = document.getElementById("photo-fallback");
const downloadButton = document.getElementById("download-button");
let activeParticipant = null;

document.getElementById("registration-link").href = CONFIG.GOOGLE_FORM_URL;
document.getElementById("program-date").textContent = CONFIG.PROGRAM_DATE;
document.getElementById("footer-year").textContent = String(new Date().getFullYear());

form.addEventListener("submit", handleLookup);
downloadButton.addEventListener("click", downloadCard);
photo.addEventListener("error", () => showPhotoFallback());
photo.addEventListener("load", () => {
  if (photo.naturalWidth > 0) photoFallback.classList.remove("visible");
});
window.addEventListener("load", scaleCardToFit);
window.addEventListener("resize", scaleCardToFit);

function showStatus(message, type = "success") {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("error", type === "error");
  statusMessage.hidden = false;
}

function setLoading(isLoading) {
  lookupButton.disabled = isLoading;
  lookupButton.querySelector("span:first-child").textContent = isLoading ? "Looking you up…" : "Find my card";
  lookupButton.querySelector("span:last-child").textContent = isLoading ? "" : "→";
}

async function handleLookup(event) {
  event.preventDefault();
  resultSection.hidden = true;
  statusMessage.hidden = true;
  const registrationNumber = registrationInput.value.trim();
  const email = emailInput.value.trim();
  if (!registrationNumber || !email) {
    showStatus("Please enter both your registration number and email address.", "error");
    (!registrationNumber ? registrationInput : emailInput).focus();
    return;
  }
  if (!emailInput.validity.valid) {
    showStatus("Please enter a valid email address.", "error");
    emailInput.focus();
    return;
  }
  setLoading(true);
  try {
    const participant = CONFIG.DEMO_MODE
      ? await findDemoParticipant(registrationNumber, email)
      : await fetchParticipant(registrationNumber, email);
    if (!participant) throw new Error("We couldn't find a registration matching those details. Check the number and email, then try again.");
    await renderCard(participant);
    showStatus("Your details are verified. Your reunion ID card is ready.");
    resultSection.hidden = false;
    requestAnimationFrame(scaleCardToFit);
    resultSection.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    showStatus(error.message || "We couldn't connect right now. Please check your connection and try again.", "error");
  } finally {
    setLoading(false);
  }
}

async function findDemoParticipant(registrationNumber, email) {
  await new Promise(resolve => window.setTimeout(resolve, 400));
  const participant = DEMO_PARTICIPANTS[registrationNumber.toUpperCase()];
  return participant && participant.email.toLowerCase() === email.toLowerCase() ? participant : null;
}

async function fetchParticipant(registrationNumber, email) {
  if (!CONFIG.APPS_SCRIPT_URL) throw new Error("The ID lookup service isn't configured yet. Please try again later.");
  let response;
  try {
    const url = new URL(CONFIG.APPS_SCRIPT_URL);
    url.searchParams.set("registrationNumber", registrationNumber);
    url.searchParams.set("email", email);
    response = await fetch(url.toString(), { method: "GET", redirect: "follow" });
  } catch (_) {
    throw new Error("We couldn't connect right now. Check your internet connection and try again.");
  }
  if (!response.ok) throw new Error("The lookup service is temporarily unavailable. Please try again in a moment.");
  let result;
  try { result = await response.json(); } catch (_) { throw new Error("The lookup service returned an unreadable response. Please try again later."); }
  if (!result.success) throw new Error(result.error || "We couldn't find a registration matching those details.");
  return result.participant || result.data || result;
}

async function renderCard(participant) {
  activeParticipant = {
    fullName: safeString(participant.fullName || participant.name || "Participant"),
    registrationNumber: safeString(participant.registrationNumber || participant.regNo || ""),
    email: safeString(participant.email || ""),
    photoUrl: safeString(participant.photoUrl || participant.photoURL || participant.photo || "")
  };
  document.getElementById("participant-name").textContent = activeParticipant.fullName;
  document.getElementById("participant-reg-number").textContent = activeParticipant.registrationNumber;
  document.getElementById("program-date").textContent = CONFIG.PROGRAM_DATE;
  photo.removeAttribute("src");
  showPhotoFallback();
  if (activeParticipant.photoUrl) {
    try {
      photo.src = await cropPhotoToPortrait(activeParticipant.photoUrl);
      photoFallback.classList.remove("visible");
    } catch (_) {
      showPhotoFallback();
    }
  }
  const nameNode = document.getElementById("participant-name");
  nameNode.classList.toggle("long-name", activeParticipant.fullName.length > 22);
  nameNode.classList.toggle("very-long-name", activeParticipant.fullName.length > 36);
  const qrNode = document.getElementById("qr-code");
  qrNode.replaceChildren();
  if (typeof QRCode === "undefined") throw new Error("The QR code library could not load. Refresh the page and try again.");
  const verification = JSON.stringify({ program: CONFIG.PROGRAM_NAME, registrationNumber: activeParticipant.registrationNumber });
  new QRCode(qrNode, { text: verification, width: 160, height: 160, colorDark: "#153f36", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.M });
}

function cropPhotoToPortrait(sourceUrl) {
  return new Promise((resolve, reject) => {
    const source = new Image();
    source.crossOrigin = "anonymous";
    source.onload = () => {
      if (!source.naturalWidth || !source.naturalHeight) return reject(new Error("Invalid participant photo."));
      const targetRatio = 3 / 4;
      const sourceRatio = source.naturalWidth / source.naturalHeight;
      let cropWidth = source.naturalWidth;
      let cropHeight = source.naturalHeight;
      let cropX = 0;
      let cropY = 0;
      if (sourceRatio > targetRatio) {
        cropWidth = source.naturalHeight * targetRatio;
        cropX = (source.naturalWidth - cropWidth) / 2;
      } else if (sourceRatio < targetRatio) {
        cropHeight = source.naturalWidth / targetRatio;
        // Keep the crop slightly above center to preserve faces near the top.
        cropY = (source.naturalHeight - cropHeight) * 0.35;
      }
      const canvas = document.createElement("canvas");
      canvas.width = 900;
      canvas.height = 1200;
      const context = canvas.getContext("2d");
      if (!context) return reject(new Error("Canvas is unavailable."));
      context.drawImage(source, cropX, cropY, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
      try { resolve(canvas.toDataURL("image/jpeg", 0.92)); }
      catch (error) { reject(error); }
    };
    source.onerror = () => reject(new Error("Participant photo could not be loaded."));
    source.src = sourceUrl;
  });
}

function scaleCardToFit() {
  const stage = document.querySelector(".card-stage");
  const container = document.getElementById("card-scale-container");
  const inner = document.getElementById("card-scale-inner");
  if (!stage || !container || !inner) return;
  const availableWidth = Math.max(0, stage.clientWidth - 22);
  if (!availableWidth) return;
  const scale = Math.min(1, availableWidth / 600);
  inner.style.transform = `scale(${scale})`;
  container.style.width = `${600 * scale}px`;
  container.style.height = `${960 * scale}px`;
}

function safeString(value) { return String(value).replace(/[\u0000-\u001f\u007f]/g, "").trim(); }

function showPhotoFallback() {
  photo.removeAttribute("src");
  photoFallback.classList.add("visible");
}

async function downloadCard() {
  if (!activeParticipant) return;
  if (typeof html2canvas === "undefined") {
    showStatus("The download tool didn't load. Refresh the page and try again.", "error");
    return;
  }
  downloadButton.disabled = true;
  downloadButton.querySelector("span:last-child").textContent = "Preparing your card…";
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const card = document.getElementById("id-card");
    const canvas = await html2canvas(card, {
      scale: 3,
      useCORS: true,
      allowTaint: false,
      backgroundColor: "#f6f3ea",
      logging: false,
      imageTimeout: 15000,
      onclone: clonedDocument => {
        const cloneInner = clonedDocument.getElementById("card-scale-inner");
        const cloneContainer = clonedDocument.getElementById("card-scale-container");
        const cloneName = clonedDocument.getElementById("participant-name");
        const cloneNameBlock = cloneName && cloneName.parentElement;
        if (cloneInner) cloneInner.style.transform = "none";
        if (cloneContainer) {
          cloneContainer.style.width = "600px";
          cloneContainer.style.height = "960px";
        }
        if (cloneName) {
          cloneName.style.lineHeight = "1.35";
          cloneName.style.paddingBottom = ".16em";
          cloneName.style.overflow = "visible";
          cloneName.style.maxHeight = "none";
          cloneName.style.webkitLineClamp = "unset";
          cloneName.style.display = "block";
          cloneName.style.whiteSpace = "normal";
        }
        if (cloneNameBlock) {
          cloneNameBlock.style.overflow = "visible";
          cloneNameBlock.style.height = "auto";
          cloneNameBlock.style.minHeight = "116px";
        }
      }
    });
    const link = document.createElement("a");
    link.download = `SORA-HEIGHTS-ID-${filenamePart(activeParticipant.registrationNumber)}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  } catch (error) {
    showStatus("We couldn't export the card. Please try again, or check that the participant photo allows image sharing.", "error");
  } finally {
    downloadButton.disabled = false;
    downloadButton.querySelector("span:last-child").textContent = "Download ID card";
  }
}

function filenamePart(value) {
  return value.replace(/[^a-z0-9_-]/gi, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "PARTICIPANT";
}
