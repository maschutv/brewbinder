// Begrenzt, wie viele Downloads gleichzeitig laufen. Zuletzt Angefordertes kommt zuerst dran:
// Beim Scrollen sind das die Bilder, die gerade zu sehen sind.

class Warteschlange {
  constructor({ gleichzeitig = 20, versuche = 3, pauseMs = 400 } = {}) {
    Object.assign(this, { gleichzeitig, versuche, pauseMs, laufend: 0, wartend: [] });
  }

  /** aufgabe: async () => ergebnis. Wirft sie einen Fehler mit endgueltig = true, wird nicht wiederholt. */
  hole(aufgabe) {
    return new Promise((fertig, fehler) => {
      this.wartend.push({ aufgabe, fertig, fehler });
      this.weiter();
    });
  }

  weiter() {
    while (this.laufend < this.gleichzeitig && this.wartend.length) {
      const { aufgabe, fertig, fehler } = this.wartend.pop();
      this.laufend++;
      this.mitWiederholung(aufgabe).then(fertig, fehler).finally(() => {
        this.laufend--;
        this.weiter();
      });
    }
  }

  async mitWiederholung(aufgabe) {
    for (let n = 1; ; n++) {
      try {
        return await aufgabe();
      } catch (f) {
        if (f.endgueltig || n >= this.versuche) throw f;
        await new Promise((r) => setTimeout(r, this.pauseMs * n));
      }
    }
  }
}

module.exports = { Warteschlange };
