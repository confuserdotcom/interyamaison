# Interyamaison

Plateforme web d'une agence de décoration : miroirs, supports, tableaux.

- Site vitrine + catalogue
- Configurateur sur mesure (3D)
- Prise de rendez-vous (showroom, domicile, vidéo)
- Commandes & paiements (CMI, virement, paiement à la livraison)
- Espace d'administration + statistiques

Langues : FR / EN.

Statut : phase de conception.

## Lancer le site

```bash
npm install
npm run dev      # http://localhost:3000 → redirige vers /fr
npm run build    # version de production
```

## Structure

- `app/[lang]/` : la page d'accueil, en `/fr` et `/en`.
- `lib/site.ts` : tous les textes (FR / EN) et l'adresse de contact.
- `lib/sketch.ts` : le moteur de dessin à la main (lignes tremblées, formes, métamorphose).
- `components/` : Hero, Journey (le récit au défilement), Configurator, Thread (la ligne laiton), Sections.
