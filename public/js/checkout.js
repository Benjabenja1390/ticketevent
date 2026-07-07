// public/js/checkout.js
// Validation basique côté client + simulation de "traitement du paiement"

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('paymentForm');
  if (!form) return;

  const overlay = document.getElementById('spinnerOverlay');
  const cardNumber = document.getElementById('cardNumber');
  const cardName = document.getElementById('cardName');
  const cardExpiry = document.getElementById('cardExpiry');
  const cardCvc = document.getElementById('cardCvc');

  // Formatage automatique du numéro de carte (espace tous les 4 chiffres)
  cardNumber.addEventListener('input', () => {
    let v = cardNumber.value.replace(/\D/g, '').slice(0, 16);
    cardNumber.value = v.replace(/(.{4})/g, '$1 ').trim();
  });

  // Formatage automatique de la date d'expiration MM/AA
  cardExpiry.addEventListener('input', () => {
    let v = cardExpiry.value.replace(/\D/g, '').slice(0, 4);
    if (v.length >= 3) v = v.slice(0, 2) + '/' + v.slice(2);
    cardExpiry.value = v;
  });

  cardCvc.addEventListener('input', () => {
    cardCvc.value = cardCvc.value.replace(/\D/g, '').slice(0, 3);
  });

  function showError(id, show) {
    const el = document.getElementById(id);
    if (el) el.style.display = show ? 'block' : 'none';
  }

  function validate() {
    let valid = true;

    const rawCard = cardNumber.value.replace(/\s/g, '');
    if (rawCard.length !== 16 || !/^\d+$/.test(rawCard)) {
      showError('errCardNumber', true);
      valid = false;
    } else showError('errCardNumber', false);

    if (cardName.value.trim().length < 2) {
      showError('errCardName', true);
      valid = false;
    } else showError('errCardName', false);

    const expiryMatch = cardExpiry.value.match(/^(\d{2})\/(\d{2})$/);
    if (!expiryMatch || parseInt(expiryMatch[1]) < 1 || parseInt(expiryMatch[1]) > 12) {
      showError('errCardExpiry', true);
      valid = false;
    } else showError('errCardExpiry', false);

    if (!/^\d{3}$/.test(cardCvc.value)) {
      showError('errCardCvc', true);
      valid = false;
    } else showError('errCardCvc', false);

    return valid;
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!validate()) return;

    // Simule un délai de traitement de paiement (1.5s) avec spinner visuel
    overlay.style.display = 'flex';
    setTimeout(() => {
      form.submit();
    }, 1500);
  });
});
