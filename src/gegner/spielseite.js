// Läuft in der Spielseite des Kerns (gegner.js fügt es ein): führt nach dem Spiel zurück zu Brewbinder.
(({ zurueck, frage, ja, nein }) => {
  const da = (id) => {
    const e = document.getElementById(id);
    return e && !e.hidden;
  };
  // Ohne den Tisch des Kerns: Nach dem Spiel käme sonst dessen eigene Deckauswahl.
  let gespielt = false;
  new MutationObserver(() => {
    if (da('match')) gespielt = true;
    else if (gespielt && (da('lobby') || da('menu'))) {
      gespielt = false;
      window.brewbinder.zurueck();
    }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });

  const neu = (art, mehr, ...kinder) => {
    const e = Object.assign(document.createElement(art), mehr);
    e.append(...kinder);
    return e;
  };
  const dialog = neu('dialog', { id: 'bb-frage' }, neu('p', { textContent: frage }), neu('div', {},
    neu('button', { className: 'bb-ja', textContent: ja, onclick: () => window.brewbinder.zurueck() }), neu('button', { textContent: nein, onclick: () => dialog.close() })));
  // Die Tasten des Spiels dürfen nicht wirken, solange gefragt wird.
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  document.body.append(dialog, neu('button', { id: 'bb-zurueck', textContent: zurueck, onclick: () => (document.querySelector('#game-over:not([hidden])') ? window.brewbinder.zurueck() : dialog.showModal()) }));

  // Wartet der Kern gerade auf den Spieler, wirkt ein Aufgeben erst nach dessen nächster Antwort. Dann gleich zurück.
  let gefragt = false;
  document.addEventListener('click', (e) => {
    const text = e.target.closest?.('button, [role=menuitem]')?.textContent.trim();
    if (!['Aufgeben', 'Concede'].includes(text)) {
      gefragt = false;
      return;
    }
    if (gefragt) {
      setTimeout(() => {
        const vorbei = document.querySelector('#game-over .actions button')?.offsetParent || [...document.querySelectorAll('button')].some((b) => b.offsetParent && /Spiel verlassen|Leave match/i.test(b.textContent));
        if (!vorbei) window.brewbinder.zurueck();
      }, 2500);
    }
    gefragt = !gefragt;
  }, true);
})
