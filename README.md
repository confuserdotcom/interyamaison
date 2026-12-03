# Interyamaison

Plateforme web d'une agence de décoration : miroirs, supports, tableaux.

- Site vitrine + catalogue
- Configurateur sur mesure (3D)
- Prise de rendez-vous (showroom, domicile, vidéo)
- Commandes & paiements (CMI, virement, paiement à la livraison)
- Espace d'administration + statistiques

Langues : FR / EN.

**Documentation : commencez par [`docs/README.md`](docs/README.md)** (carte des docs), puis [`docs/STATUS.md`](docs/STATUS.md) (où en est le travail). Les règles de travail, pour les personnes comme pour les IA, sont dans [`AGENTS.md`](AGENTS.md).

## Lancer le site

```bash
npm install
npm run dev      # http://localhost:3000 → redirige vers /fr
npm run build    # version de production
npm run check    # lint + types + tests, à lancer avant chaque commit
```

## Structure

- `app/[lang]/` : la page d'accueil, en `/fr` et `/en`.
- `app/[lang]/configurateur/` : le configurateur 3D.
- `lib/site.ts` : tous les textes (FR / EN) et l'adresse de contact.
- `lib/sketch.ts` : le moteur de dessin à la main (lignes tremblées, formes, métamorphose).
- `lib/mirror.ts` : le vrai miroir (contour en mètres, surface, poids estimé, lien partageable).
- `lib/pendulum.ts` : la physique du miroir accroché (pendule amorti).
- `components/studio/` : la scène 3D (pièce, miroir, reflets, LED, buée).
- `components/` : Hero, Journey (le récit au défilement), Configurator, Thread (la ligne laiton), Sections.
