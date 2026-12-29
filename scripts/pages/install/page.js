/* global document, navigator, window, fetch */
// /install/ page (K-PLT-164). Without this script the page still works: the download button leads
// to the latest release on GitHub.
(function () {
  if (!/Windows NT/.test(navigator.userAgent)) {
    document.getElementById('not-windows').hidden = false;
  }

  // The file name carries the version, so GitHub has no stable direct link to it: ask which file
  // the latest release has. Offline, rate limited or unexpected answer: keep the release page.
  var files = 'https://github.com/R4ph3rd/kilo/releases/download/';
  fetch('https://api.github.com/repos/R4ph3rd/kilo/releases/latest')
    .then(function (response) {
      return response.ok ? response.json() : null;
    })
    .then(function (release) {
      var asset = ((release && release.assets) || []).find(function (a) {
        return (
          /^Kilo-Installer-\d+\.\d+\.\d+-windows\.exe$/.test(a.name) &&
          String(a.browser_download_url).indexOf(files) === 0
        );
      });
      if (!asset) return;
      document.getElementById('download').href = asset.browser_download_url;
      document.getElementById('download-hint').textContent = 'Fichier : ' + asset.name;
    })
    .catch(function () {});

  var status = document.getElementById('copy-status');
  document.querySelectorAll('[data-copy]').forEach(function (button) {
    button.addEventListener('click', function () {
      var block = document.getElementById(button.getAttribute('data-copy'));
      // Refused or missing clipboard (old browser, no https): select the text instead.
      var select = function () {
        window.getSelection().selectAllChildren(block);
        status.textContent = 'Texte sélectionné : copiez-le avec Ctrl+C.';
      };
      if (!navigator.clipboard) return select();
      navigator.clipboard.writeText(block.textContent).then(function () {
        status.textContent = 'Prompt copié.';
      }, select);
    });
  });
})();
