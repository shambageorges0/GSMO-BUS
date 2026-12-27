/* GSMO/BUS V65 — scanner caméra fiable Android/iPhone.
   La caméra ne s'ouvre qu'après une action explicite de l'utilisateur.
   Sur iPhone, le bouton de capture native utilise l'appareil photo du téléphone. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let stream = null, reader = null, scanBox = null, currentCallback = null, loadingZXing = null;

  function stopCamera() {
    try { reader?.reset(); } catch (_) {}
    reader = null;
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;
    const video = $('gsmoV65Video');
    if (video) { try { video.pause(); } catch (_) {} video.srcObject = null; }
  }
  function closeScanner() {
    stopCamera();
    if (scanBox) scanBox.remove();
    scanBox = null;
    currentCallback = null;
  }
  function loadZXing() {
    if (window.ZXing?.BrowserMultiFormatReader) return Promise.resolve(window.ZXing);
    if (loadingZXing) return loadingZXing;
    loadingZXing = new Promise((resolve, reject) => {
      const previousScript = $('gsmo-zxing-lib');
      if (previousScript && !window.ZXing?.BrowserMultiFormatReader) previousScript.remove();
      const script = document.createElement('script');
      script.id = 'gsmo-zxing-lib';
      script.src = 'https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js';
      script.onload = () => window.ZXing?.BrowserMultiFormatReader ? resolve(window.ZXing) : reject(new Error('Lecteur de codes incompatible.'));
      script.onerror = () => reject(new Error('Impossible de charger le lecteur QR/code-barres.'));
      document.head.appendChild(script);
    }).finally(() => { loadingZXing = null; });
    return loadingZXing;
  }
  function finish(code) {
    const value = String(code ?? '').trim();
    if (!value) return;
    const callback = currentCallback;
    closeScanner();
    if (typeof callback === 'function') callback(value);
  }
  function showScanner(onCode) {
    const host = $('view');
    if (!host) return;
    closeScanner();
    currentCallback = onCode;
    scanBox = document.createElement('section');
    scanBox.id = 'gsmoV65ScanBox';
    scanBox.className = 'g9card';
    scanBox.style.cssText = 'display:block!important;visibility:visible!important;background:#fff;color:#17263b;border:2px solid #0891b2;border-radius:12px;padding:14px;margin:12px 0;position:relative;z-index:20';
    scanBox.innerHTML = [
      '<h3 style="margin:0 0 10px">Scanner QR / code-barres</h3>',
      '<p class="muted">Choisissez la caméra en direct ou ouvrez l’appareil photo du téléphone. La saisie manuelle reste disponible.</p>',
      '<button type="button" class="btn full" id="gsmoV65Live" style="min-height:48px">📷 ACTIVER LA CAMÉRA EN DIRECT</button>',
      '<label for="gsmoV65Capture" class="btn light full" style="display:block;text-align:center;cursor:pointer;padding:13px">OUVRIR L’APPAREIL PHOTO DU TÉLÉPHONE</label>',
      '<input id="gsmoV65Capture" type="file" accept="image/*" capture="environment" style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none">',
      '<video id="gsmoV65Video" playsinline autoplay muted style="display:none;width:100%;min-height:220px;max-height:360px;object-fit:contain;background:#111;border-radius:12px;margin-top:10px"></video>',
      '<p id="gsmoV65Status" role="status" aria-live="polite" class="notice">La caméra démarrera après votre choix.</p>',
      '<label for="gsmoV65Manual">Code du produit (saisie manuelle)</label>',
      '<input id="gsmoV65Manual" type="text" autocomplete="off" inputmode="text" placeholder="Entrez le code du produit">',
      '<button type="button" class="btn light full" id="gsmoV65UseManual">UTILISER CE CODE</button>',
      '<button type="button" class="btn danger full" id="gsmoV65Close">FERMER LE SCANNER</button>'
    ].join('');
    host.appendChild(scanBox);
    $('gsmoV65Close').onclick = closeScanner;
    $('gsmoV65UseManual').onclick = () => {
      const value = $('gsmoV65Manual')?.value.trim();
      if (!value) { alert('Saisissez un code produit.'); return; }
      finish(value);
    };
    $('gsmoV65Manual').addEventListener('keydown', event => {
      if (event.key === 'Enter') $('gsmoV65UseManual').click();
    });
    $('gsmoV65Live').onclick = startLiveCamera;
    $('gsmoV65Capture').onchange = decodeCapturedImage;
  }
  async function startLiveCamera() {
    const status = $('gsmoV65Status'), video = $('gsmoV65Video'), button = $('gsmoV65Live');
    if (!status || !video || !button) return;
    button.disabled = true;
    status.textContent = 'Demande d’autorisation de la caméra…';
    try {
      if (!window.isSecureContext) throw new Error('La caméra exige une adresse HTTPS.');
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Caméra en direct non accessible dans cette fenêtre. Utilisez « Ouvrir l’appareil photo du téléphone ».');
      stream = await navigator.mediaDevices.getUserMedia({ audio:false, video:{ facingMode:{ ideal:'environment' }, width:{ ideal:1280 }, height:{ ideal:720 } } });
      if (!$('gsmoV65Video')) { stopCamera(); return; }
      video.srcObject = stream;
      video.style.display = 'block';
      await video.play();
      status.textContent = 'Caméra active. Présentez le code devant l’objectif.';
      const ZX = await loadZXing();
      if (!$('gsmoV65Video')) { stopCamera(); return; }
      reader = new ZX.BrowserMultiFormatReader();
      reader.decodeFromVideoElement(video, result => {
        if (result?.getText && $('gsmoV65ScanBox')) finish(result.getText());
      });
    } catch (error) {
      status.textContent = 'Caméra en direct indisponible : ' + (error?.message || 'autorisation refusée') + '. Essayez l’appareil photo du téléphone ou la saisie manuelle.';
      stopCamera();
    } finally {
      if ($('gsmoV65Live')) $('gsmoV65Live').disabled = false;
    }
  }
  async function decodeCapturedImage(event) {
    const file = event.target.files?.[0], status = $('gsmoV65Status');
    if (!file || !status) return;
    status.textContent = 'Lecture du code sur la photo…';
    const objectUrl = URL.createObjectURL(file), image = new Image();
    image.onload = async () => {
      try {
        if ('BarcodeDetector' in window) {
          try {
            const supported = await window.BarcodeDetector.getSupportedFormats();
            const formats = ['qr_code','ean_13','ean_8','code_128','code_39','upc_a','upc_e','itf'].filter(x => supported.includes(x));
            if (formats.length) {
              const detector = new window.BarcodeDetector({ formats }), codes = await detector.detect(image);
              if (codes.length && codes[0].rawValue) { URL.revokeObjectURL(objectUrl); finish(codes[0].rawValue); return; }
            }
          } catch (_) {}
        }
        const ZX = await loadZXing(), imageReader = new ZX.BrowserMultiFormatReader();
        const result = await imageReader.decodeFromImageElement(image);
        URL.revokeObjectURL(objectUrl);
        if (result?.getText) finish(result.getText());
        else throw new Error('Aucun code lisible sur cette photo.');
      } catch (error) {
        URL.revokeObjectURL(objectUrl);
        if ($('gsmoV65Status')) $('gsmoV65Status').textContent = (error?.message || 'Code non détecté') + ' — prenez une photo plus nette ou saisissez le code manuellement.';
      }
    };
    image.onerror = () => { URL.revokeObjectURL(objectUrl); if ($('gsmoV65Status')) $('gsmoV65Status').textContent = 'Impossible de lire cette photo. Réessayez.'; };
    image.src = objectUrl;
  }
  function attachProductButton() {
    const button = $('v34ScanProduct');
    if (!button || button.dataset.gsmoV65Attached === '1') return;
    button.dataset.gsmoV65Attached = '1';
    button.onclick = event => {
      event.preventDefault();
      showScanner(code => {
        const field = $('v34CodeValue');
        if (field) field.value = code;
        const trigger = $('v34ScanProduct');
        if (trigger) trigger.textContent = 'CODE LU : ' + code;
      });
    };
  }
  function attachSearchButton() {
    const button = $('v34SearchScan');
    if (!button || button.dataset.gsmoV65Attached === '1') return;
    button.dataset.gsmoV65Attached = '1';
    button.onclick = event => {
      event.preventDefault();
      showScanner(code => {
        const list = typeof products !== 'undefined' && Array.isArray(products) ? products : [];
        const product = list.find(item => String(item.barcode || item.code || item.code_barre || item.codeBarres || '') === String(code));
        const host = $('view');
        if (host) {
          const result = document.createElement('div');
          result.className = 'notice';
          result.textContent = product ? (product.name || product.nom || 'Produit') + ' — Stock : ' + (product.qty ?? product.quantite ?? '—') : 'Aucun produit correspondant au code ' + code;
          host.appendChild(result);
        }
      });
    };
  }
  function attachButtons() { attachProductButton(); attachSearchButton(); }
  const previousShow = window.show;
  if (typeof previousShow === 'function') {
    window.show = function (section) {
      const result = previousShow.apply(this, arguments);
      setTimeout(attachButtons, 180);
      setTimeout(attachButtons, 600);
      return result;
    };
  }
  const view = $('view');
  if (view && window.MutationObserver) {
    const observer = new MutationObserver(attachButtons);
    observer.observe(view, { childList:true, subtree:true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attachButtons);
  else attachButtons();
  window.GSMOCameraScannerV65 = { open:showScanner, close:closeScanner };
})();

/* GSMO/BUS V67 — bouton caméra toujours visible à côté du champ de code QR/barres. */
(function () {
  'use strict';
  const view = () => document.getElementById('view');
  const isCodeField = input => {
    if (!input || !/^(INPUT|TEXTAREA)$/.test(input.tagName)) return false;
    const meta = [input.id, input.name, input.placeholder, input.getAttribute('aria-label'), input.getAttribute('title')].join(' ').toLowerCase();
    const parentText = (input.parentElement?.innerText || '').slice(0, 500).toLowerCase();
    return /(qr|code.?bar|barcode|code.?produit|code.?article|scanner|scan)/i.test(meta + ' ' + parentText);
  };
  function addCameraButtons() {
    const root = view();
    if (!root) return;
    const candidates = Array.from(root.querySelectorAll('input,textarea')).filter(isCodeField);
    const scanButtons = Array.from(root.querySelectorAll('button')).filter(b => /(qr|code.?bar|scanner|scan)/i.test(b.innerText || b.textContent || ''));
    for (const input of candidates) {
      const parent = input.parentElement;
      if (!parent || parent.querySelector('.gsmo-v67-camera-button')) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn full gsmo-v67-camera-button';
      button.textContent = '📷 OUVRIR LA CAMÉRA POUR SCANNER';
      button.style.cssText = 'display:block!important;visibility:visible!important;width:100%;min-height:50px;margin:10px 0;background:#087da5;color:#fff;border:0;border-radius:10px;font-weight:700;font-size:15px;position:relative;z-index:30';
      button.addEventListener('click', function () {
        const open = window.GSMOCameraScannerV65?.open;
        if (typeof open !== 'function') {
          alert('Le module caméra est en cours de chargement. Fermez puis rouvrez cet écran.');
          return;
        }
        open(code => {
          input.value = code;
          input.dispatchEvent(new Event('input', { bubbles:true }));
          input.dispatchEvent(new Event('change', { bubbles:true }));
        });
      });
      input.insertAdjacentElement('afterend', button);
    }
    for (const trigger of scanButtons) {
      if (trigger.dataset.gsmoV67Camera === '1') continue;
      trigger.dataset.gsmoV67Camera = '1';
      trigger.addEventListener('click', function () {
        setTimeout(addCameraButtons, 80);
      }, true);
    }
  }
  const start = () => {
    addCameraButtons();
    const root = view();
    if (root && window.MutationObserver) {
      new MutationObserver(addCameraButtons).observe(root, { childList:true, subtree:true, attributes:true, attributeFilter:['placeholder','aria-label','title'] });
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  window.addEventListener('load', () => setTimeout(addCameraButtons, 300));
})();
