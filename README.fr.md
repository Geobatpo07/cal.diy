[English](./README.md) | Français

# Cal.diy pour geovanylaguerre.net

Un calendrier de prise de rendez-vous auto-hébergé pour [geovanylaguerre.net](https://geovanylaguerre.net), fork de [Cal.diy](https://github.com/calcom/cal.diy).

URL publique du calendrier : **À COMPLÉTER : URL publique**

## Statut

> [!WARNING]
> Projet personnel. À utiliser à vos risques. Cal.diy est l'édition communautaire open source de Cal.com, destinée à ceux qui hébergent eux-mêmes leur instance, et recommandée uniquement pour un usage personnel, hors production. L'auto-hébergement demande de solides connaissances en administration de serveurs, en gestion de bases de données et en sécurisation des données sensibles. Aucune disponibilité n'est garantie.

## Architecture

- Application web Next.js (`apps/web`) hébergée sur Vercel.
- Base PostgreSQL sur Supabase (région `eu-west-1`), accessible via le pooler Supavisor.
- Le calendrier est intégré au site Jekyll par un embed qui ne se charge qu'après un clic.

## Déploiement

Voir le [guide de déploiement (en anglais)](./docs/self-hosting-supabase-vercel.md) (réglages Vercel, variables d'environnement, secrets, migrations). Deux points d'attention :

- Le plan Vercel Pro est nécessaire : le README amont l'exige, et `apps/web/vercel.json` planifie des crons plus fréquents que ce que le plan Hobby autorise.
- Un projet Supabase gratuit est mis en pause après une période d'inactivité.

## Différences avec l'amont

Par rapport à [calcom/cal.diy](https://github.com/calcom/cal.diy) (`git diff upstream/main...main`) :

- `docs/self-hosting-supabase-vercel.md` : guide de déploiement Supabase et Vercel (en anglais).
- `.env.example` : commentaires expliquant les deux URL du pooler Supabase (valeurs inchangées).
- `README.md` et `README.fr.md` : README propres au fork. Le README amont est conservé tel quel dans [`docs/README.upstream.md`](./docs/README.upstream.md).

Le code de l'application et le schéma Prisma ne sont pas modifiés.

## Synchroniser avec l'amont

```bash
git remote add upstream https://github.com/calcom/cal.diy.git   # une seule fois
git fetch upstream
git checkout -b chore/sync-upstream main
git merge upstream/main
```

Seul `README.md` devrait entrer en conflit, car l'amont modifie son propre README. Gardez la version de ce fork et mettez à jour la copie de l'amont :

```bash
git checkout --ours README.md
{ printf '%s\n\n' '> Upstream README from [calcom/cal.diy](https://github.com/calcom/cal.diy), kept unchanged below (relative links may not resolve from `docs/`).'; git show upstream/main:README.md; } > docs/README.upstream.md
git add README.md docs/README.upstream.md
git commit
```

## Licence et crédits

Publié sous [licence MIT](./LICENSE). Copyright (c) 2020-present Cal.com, Inc., conservé comme dans le fichier de licence. Basé sur [calcom/cal.diy](https://github.com/calcom/cal.diy).

Ce projet n'est pas affilié à Cal.com. Cal.com et les noms et marques associés appartiennent à leurs propriétaires respectifs.

Maintenu par [Geobatpo07](https://github.com/Geobatpo07) pour [geovanylaguerre.net](https://geovanylaguerre.net).
