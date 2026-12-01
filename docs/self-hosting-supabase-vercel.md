# Déployer Cal.diy sur Vercel avec Supabase

Ce guide décrit un déploiement avec une base PostgreSQL Supabase (plan gratuit) et l'application web sur Vercel. Aucun changement de code n'est nécessaire : tout se règle par variables d'environnement et par les réglages du projet Vercel.

> **Plan Vercel** : le README du dépôt indique que le plan Pro est requis (limite du nombre de fonctions serverless du plan gratuit). Les tâches planifiées de `apps/web/vercel.json` s'exécutent aussi toutes les minutes ou toutes les 5 minutes, ce que le plan Hobby n'autorise pas (cron limités à une exécution par jour).

## 1. Créer le projet Supabase

1. Créez un projet dans le tableau de bord Supabase (par exemple `cal-diy`, région `eu-west-1`).
2. Notez le mot de passe de la base. S'il contient des caractères spéciaux (`@`, `:`, `/`, `?`, `#`), encodez-les en pourcentage dans les URL (`@` devient `%40`).
3. Notez la référence du projet (`<ref-projet>`, visible dans l'URL du tableau de bord).

## 2. Choisir les chaînes de connexion

Sur le plan gratuit, la connexion directe (`db.<ref>.supabase.co`) n'est disponible qu'en IPv6. Vercel (build et fonctions) a besoin d'IPv4 : utilisez le pooler Supavisor (bouton **Connect** du tableau de bord, onglet *Connection string*).

| Variable | Mode du pooler | Port | Usage |
| --- | --- | --- | --- |
| `DATABASE_URL` | Transaction | 6543 | Requêtes de l'application, fonctions serverless |
| `DATABASE_DIRECT_URL` | Session | 5432 | `prisma migrate deploy` (verrous consultatifs, DDL) |

Formats (remplacez les valeurs entre chevrons) :

```text
DATABASE_URL="postgresql://postgres.<ref-projet>:<mot-de-passe>@aws-0-eu-west-1.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1"
DATABASE_DIRECT_URL="postgresql://postgres.<ref-projet>:<mot-de-passe>@aws-0-eu-west-1.pooler.supabase.com:5432/postgres"
```

Le nom d'hôte exact (`aws-0-…` ou `aws-1-…`) est celui affiché par Supabase : copiez-le depuis le tableau de bord. L'utilisateur est toujours `postgres.<ref-projet>` avec le pooler.

Pourquoi deux URL : `packages/prisma/schema.prisma` lit `DATABASE_URL` (runtime) et `DATABASE_DIRECT_URL` (`directUrl`, utilisée par Prisma Migrate). Le mode Transaction ne convient pas aux migrations, d'où le mode Session pour la seconde.

## 3. Réglages du projet Vercel

À définir dans l'interface Vercel (aucun `vercel.json` racine n'est ajouté : avec *Root Directory* = `apps/web`, c'est `apps/web/vercel.json`, qui contient les crons, que Vercel lit).

| Réglage | Valeur |
| --- | --- |
| Framework Preset | Next.js |
| Root Directory | `apps/web` |
| Include source files outside of the Root Directory | Activé (monorepo) |
| Install Command | Par défaut (Yarn 4.12 est détecté via `packageManager` et Corepack) |
| Build Command | `cd ../.. && yarn build` |
| Output Directory | Par défaut (`.next`) |
| Node.js Version | 22.x (la version du `Dockerfile`) |
| Function Region | Dublin, `dub1` (Settings → Functions) |

`yarn build` à la racine exécute `turbo run build --filter=@calcom/web...`. Le filtre `...` inclut les dépendances de `@calcom/web`, dont `@calcom/prisma` : son script `build` (`auto-migrations.ts`) tourne donc **avant** `next build`.

## 4. Variables d'environnement Vercel

Environnements : Production (et Preview si vous voulez des déploiements de prévisualisation ; attention, ils utiliseraient la même base).

| Variable | Valeur |
| --- | --- |
| `DATABASE_URL` | Pooler Transaction, voir section 2 |
| `DATABASE_DIRECT_URL` | Pooler Session, voir section 2 |
| `NEXTAUTH_SECRET` | Secret aléatoire (section 5) |
| `CALENDSO_ENCRYPTION_KEY` | Clé de 32 caractères (section 5) |
| `NEXT_PUBLIC_WEBAPP_URL` | URL publique, par exemple `https://cal.exemple.fr` (sans `/` final) |
| `NEXTAUTH_URL` | Même valeur que `NEXT_PUBLIC_WEBAPP_URL` |
| `CALCOM_TELEMETRY_DISABLED` | `1` |
| `MAX_OLD_SPACE_SIZE` | `4096` |
| `NODE_OPTIONS` | `--max-old-space-size=4096` |
| `CRON_API_KEY` | Chaîne aléatoire (protège les routes `/api/cron/*`) |

Notes :

- `NEXTAUTH_SECRET`, `CALENDSO_ENCRYPTION_KEY` et `NEXTAUTH_URL` sont vérifiés au build par `apps/web/next.config.ts` : s'ils manquent, le build échoue.
- `MAX_OLD_SPACE_SIZE` n'est lue que par le `Dockerfile` (argument de build). Sur Vercel elle est sans effet par elle-même : c'est `NODE_OPTIONS` qui fixe la mémoire de Node pendant le build.
- Ne changez jamais `CALENDSO_ENCRYPTION_KEY` après coup : les identifiants des calendriers déjà chiffrés deviendraient illisibles.
- `NEXT_PUBLIC_WEBAPP_URL` est intégrée au build : un changement demande un nouveau déploiement.

## 5. Générer les secrets

**PowerShell** :

```powershell
# NEXTAUTH_SECRET (32 octets, base64)
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)

# CALENDSO_ENCRYPTION_KEY (24 octets, base64 : 32 caractères)
$b = New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
```

**openssl** :

```bash
openssl rand -base64 32   # NEXTAUTH_SECRET
openssl rand -base64 24   # CALENDSO_ENCRYPTION_KEY
```

Conservez ces valeurs dans un gestionnaire de mots de passe, jamais dans le dépôt.

## 6. Vérifier que les migrations ont été appliquées

Dans les logs du déploiement (Vercel → Deployments → le déploiement → *Build Logs*), cherchez la ligne `@calcom/prisma:build`. Après la mention de `prisma migrate deploy`, vous devez voir :

- premier déploiement : `N migrations found in prisma/migrations`, puis `All migrations have been successfully applied.`
- déploiements suivants : `No pending migrations to apply.`

Messages qui indiquent que les migrations ont été **sautées** (le build peut réussir malgré tout, avec une base vide) :

- `SKIP_DB_MIGRATIONS set, skipping migrations`
- `No DATABASE_URL found, skipping migrations`
- `No DATABASE_DIRECT_URL found, skipping migrations`
- `Prisma can't be initialized, skipping migrations`

Contrôle complémentaire : dans Supabase, *Table Editor* doit afficher les tables (`User`, `Booking`, `EventType`, …) et la table `_prisma_migrations`.

## 7. En cas d'échec des migrations

1. Dans Vercel, ajoutez `SKIP_DB_MIGRATIONS=1` et redéployez : le build passe sans toucher à la base.
2. Appliquez les migrations à la main depuis votre poste, avec le pooler Session (port 5432) :

   ```bash
   export DATABASE_URL="<URL pooler Session>"
   export DATABASE_DIRECT_URL="<URL pooler Session>"
   yarn workspace @calcom/prisma db-deploy
   ```

   PowerShell :

   ```powershell
   $env:DATABASE_URL = "<URL pooler Session>"
   $env:DATABASE_DIRECT_URL = "<URL pooler Session>"
   yarn workspace @calcom/prisma db-deploy
   ```

3. Une fois la base à jour, retirez `SKIP_DB_MIGRATIONS` (ou laissez-la à `1` et migrez à la main à chaque mise à jour).

Causes fréquentes : mot de passe mal encodé, utilisateur sans le suffixe `.<ref-projet>`, port 6543 utilisé pour `DATABASE_DIRECT_URL`, projet Supabase en pause (plan gratuit après une semaine d'inactivité).
