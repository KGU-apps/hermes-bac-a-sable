// Erreurs HTTP explicites, mappées par le gestionnaire d'erreurs de app.js.
export class ErreurHttp extends Error {
  constructor(message, statut = 400) {
    super(message);
    this.statut = statut;
  }
}
