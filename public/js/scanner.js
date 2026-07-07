// public/js/scanner.js
// Scan de QR code via webcam (html5-qrcode) + saisie manuelle + affichage résultat + compteur live

document.addEventListener('DOMContentLoaded', () => {
  const resultBox = document.getElementById('scanResult');
  const manualInput = document.getElementById('manualId');
  const manualBtn = document.getElementById('manualBtn');
  const counterValue = document.getElementById('counterValue');
  const totalValue = document.getElementById('totalValue');

  let lastScanTime = 0;
  const SCAN_COOLDOWN_MS = 2500; // évite les doubles scans immédiats

  function showResult(type, title, subtitle) {
    resultBox.className = 'scan-result show ' + type;
    resultBox.innerHTML = `<div>${title}</div>` + (subtitle ? `<div style="font-weight:400; font-size:14px; margin-top:8px;">${subtitle}</div>` : '');
  }

  async function sendScan(body) {
    try {
      const res = await fetch('/admin/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();

      if (data.result === 'valide') {
        showResult('ok', '✅ Billet valide — Entrée autorisée', `${data.buyer_name} — ${data.event_name}`);
      } else if (data.result === 'déjà_utilisé') {
        showResult('warn', '⚠️ Billet déjà utilisé', data.message);
      } else {
        showResult('bad', '❌ Billet invalide / inconnu', data.message);
      }

      refreshCounter();
    } catch (err) {
      showResult('bad', '❌ Erreur de communication avec le serveur', err.message);
    }
  }

  async function refreshCounter() {
    try {
      const res = await fetch('/admin/count');
      const data = await res.json();
      counterValue.textContent = data.validatedCount;
      totalValue.textContent = data.total;
    } catch (err) { /* silencieux */ }
  }

  // --- Saisie manuelle ---
  manualBtn.addEventListener('click', () => {
    const id = manualInput.value.trim();
    if (!id) return;
    sendScan({ manualId: id });
    manualInput.value = '';
  });

  manualInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') manualBtn.click();
  });

  // --- Scanner caméra via html5-qrcode ---
  if (window.Html5Qrcode) {
    const qrRegionId = 'reader';
    const html5QrCode = new Html5Qrcode(qrRegionId);

    const config = { fps: 10, qrbox: { width: 240, height: 240 } };

    Html5Qrcode.getCameras().then(cameras => {
      if (cameras && cameras.length) {
        const cameraId = cameras[0].id;
        html5QrCode.start(
          cameraId,
          config,
          (decodedText) => {
            const now = Date.now();
            if (now - lastScanTime < SCAN_COOLDOWN_MS) return;
            lastScanTime = now;
            sendScan({ payload: decodedText });
          },
          (errorMessage) => { /* scan en cours, ignorer les erreurs de frame */ }
        );
      } else {
        document.getElementById('reader').innerHTML = '<p style="color:#9aa0ad; text-align:center;">Aucune caméra détectée. Utilisez la saisie manuelle ci-dessous.</p>';
      }
    }).catch(err => {
      document.getElementById('reader').innerHTML = '<p style="color:#9aa0ad; text-align:center;">Impossible d\'accéder à la caméra. Utilisez la saisie manuelle ci-dessous.</p>';
    });
  }

  refreshCounter();
  setInterval(refreshCounter, 5000);
});
