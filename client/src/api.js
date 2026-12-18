export class ErreurApi extends Error {
  constructor(statut, message, erreurs = null) {
    super(message);
    this.statut = statut;
    /** Messages par champ, quand le serveur en renvoie : { email: '...' } */
    this.erreurs = erreurs;
  }
}

/** Appel à l'API Express. Lève une ErreurApi avec un message en français. */
export async function api(chemin, { methode = 'GET', corps } = {}) {
  let reponse;
  try {
    reponse = await fetch(`/api${chemin}`, {
      method: methode,
      headers: corps ? { 'Content-Type': 'application/json' } : undefined,
      body: corps ? JSON.stringify(corps) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new ErreurApi(0, 'Le serveur ne répond pas. Vérifiez que l\'application est bien lancée.');
  }

  if (reponse.status === 204) return null;

  let donnees = null;
  try {
    donnees = await reponse.json();
  } catch {
    // réponse sans JSON (serveur arrêté derrière le proxy, par exemple)
  }

  if (!reponse.ok) {
    throw new ErreurApi(
      reponse.status,
      donnees?.message ?? 'Le serveur ne répond pas. Réessayez dans un instant.',
      donnees?.erreurs ?? null,
    );
  }
  return donnees;
}
