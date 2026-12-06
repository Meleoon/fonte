# API Fonte (lecture pour le Dashboard)

Le serveur de synchro de Fonte (`sync/`, un Cloudflare Worker + base D1 sur **ton** compte) expose une petite API en
**lecture seule** pour ton Dashboard.

## Clé
- Crée-la dans l'appli : **Réglages › Accès Dashboard › Créer une clé**. Elle commence par `fnt_` et n'est affichée qu'une fois.
- Le serveur ne garde que son empreinte SHA-256. Révocable à tout moment au même endroit.
- Lecture seule : elle ne peut ni écrire, ni synchroniser, ni gérer les appareils.
- **Les photos ne sont jamais accessibles** : elles ne quittent pas le téléphone.
- Limite : 60 appels par minute et par clé (au-delà : `429`).
- À ranger côté Dashboard dans un fichier ignoré par Git ou une variable d'environnement, jamais dans un dépôt.

## Appels
En-tête : `Authorization: Bearer fnt_…`. Réponses JSON. Erreurs : `{ "error": "message en français" }` avec 401
(clé absente, fausse ou révoquée), 405 (autre chose que GET), 429 (trop d'appels), 404.

### `GET /v1/api/ping`
`{ "ok": true }` si la clé est valide.

### `GET /v1/api/workouts?limit=40`
Les séances terminées, de la plus récente à la plus ancienne (`limit` de 1 à 500, 40 par défaut). Même forme que
l'ancienne route `/api/hevy` du Dashboard (échauffements exclus) :
```json
{
  "count": 128,
  "workouts": [{
    "id": "uuid", "title": "Haut A", "start": "2026-11-02T17:00:00.000Z", "end": "2026-11-02T18:05:00.000Z",
    "exercises": [{
      "title": "Développé couché (barre)", "exId": "bench", "muscle": "Pectoraux",
      "sets": [{ "kg": 80, "reps": 6, "sec": null, "m": null, "type": "n", "rpe": 8 }]
    }]
  }]
}
```
`type` : `n` normale, `d` dégressive, `f` jusqu'à l'échec. `exId` est stable (voir `app/src/exercises.js`) : c'est la
meilleure clé pour relier un exercice à la table `LIFTS` du Dashboard. `muscle` = muscle principal, en français.

### `GET /v1/api/measures`
`{ "measures": [{ "date": "2026-12-06T11:00:00.000Z", "values": { "poids": 82.5, "taille": 88 } }] }`
Clés possibles : `poids` (kg), `gras` (%), `cou`, `epaules`, `poitrine`, `bras`, `taille`, `hanches`, `cuisse`, `mollet` (cm).

## Tester
```
FONTE_URL=https://fonte-sync.<ton-sous-domaine>.workers.dev FONTE_KEY=fnt_… node sync/scripts/test-api.mjs
```

## Fonctionnement de la synchro (pour mémoire)
- Pas de compte : le premier appareil initialise le serveur (refusé ensuite), les autres s'associent avec un code à
  8 caractères valable 10 minutes et à usage unique (10 essais par minute au plus).
- Chaque élément a un `id` (UUID), un `updatedAt` et `deleted` : la version la plus récente gagne. Un `updatedAt` à plus
  de 24 h dans le futur est refusé.
- Tables synchronisées : `workouts`, `routines`, `folders`, `exercises`, `measures`. Jamais `photos` ni la séance en cours.
- Coût : offre gratuite Cloudflare (Workers 100 000 requêtes/jour, D1 5 Go) — très au-dessus d'un usage personnel.
