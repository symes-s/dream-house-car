// The camera page for signing in: point the camera at the QR card, and we go to /join with its code.
// Plain script (the server's rules allow only scripts from this site). Decoding uses the phone's own
// QR reader when it has one (BarcodeDetector), otherwise jsQR (/scan/jsQR.js).
(function () {
  var video = document.getElementById('v');
  var msg = document.getElementById('msg');
  var start = document.getElementById('start');
  var stream = null;
  var done = false;
  var detector = null;
  if ('BarcodeDetector' in window) {
    try { detector = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { detector = null; }
  }
  var canvas = document.createElement('canvas');
  var ctx = canvas.getContext('2d', { willReadFrequently: true });

  function say(text) { msg.textContent = text; }

  // Only a card from this game is accepted: a link to /join with a code in it, at this address or one the game also
  // has (data-sites, from the server). The code is only ever sent to the site we are on.
  var sites = (msg.getAttribute('data-sites') || '').split(' ').concat(location.origin);
  function codeFrom(text) {
    try {
      var u = new URL(text, location.href);
      if (sites.indexOf(u.origin) >= 0 && u.pathname === '/join') {
        var c = u.searchParams.get('code');
        if (c && c.length <= 200) return c;
      }
    } catch (e) { /* not a link */ }
    return null;
  }

  function found(text) {
    var code = codeFrom(text);
    if (!code) { say('That is not a Dream House Car card. Try your card again.'); return false; }
    done = true;
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    say('Got it! Coming in…');
    location.href = '/join?code=' + encodeURIComponent(code);
    return true;
  }

  function look() {
    if (done) return;
    var w = video.videoWidth, h = video.videoHeight;
    if (!w || !h) return void setTimeout(look, 150);
    var scale = Math.min(1, 640 / w);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    var next = function () { if (!done) setTimeout(look, 120); };
    if (detector) {
      detector.detect(canvas).then(function (codes) {
        if (codes.length && found(codes[0].rawValue)) return;
        next();
      }, next);
    } else {
      var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      var r = window.jsQR && window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
      if (r && r.data && found(r.data)) return;
      next();
    }
  }

  function open() {
    start.hidden = true;
    say('Opening the camera…');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      start.hidden = false;
      return say('This browser cannot open the camera here. Type your code instead.');
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }).then(function (s) {
      stream = s;
      video.srcObject = s;
      video.hidden = false;
      return video.play();
    }).then(function () {
      say('Hold your card up to the camera.');
      look();
    }).catch(function () {
      video.hidden = true;
      start.hidden = false;
      say('The camera did not open. Tap the button and choose Allow, or type your code instead.');
    });
  }

  start.addEventListener('click', open);
  open();
})();
