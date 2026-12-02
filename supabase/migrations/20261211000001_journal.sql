-- Phase 11: the ideas journal moves from the code to the database, so the atelier writes and
-- corrects articles in the admin. Three states: hidden (not on the site), draft (on the site but
-- kept out of Google) and reviewed (read by the atelier, listed for Google).
-- The four articles written so far are copied in as drafts, as they were on the site.

create table public.journal_articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 80),
  status text not null default 'hidden' check (status in ('hidden', 'draft', 'reviewed')),
  published_on date not null default current_date,
  room text check (room in ('salle-de-bain', 'entree', 'salon', 'chambre', 'bureau', 'salon-de-coiffure', 'commerces')),
  title_fr text not null check (char_length(title_fr) between 1 and 140),
  title_en text not null default '' check (char_length(title_en) <= 140),
  description_fr text not null check (char_length(description_fr) between 1 and 300),
  description_en text not null default '' check (char_length(description_en) <= 300),
  -- "## " starts a heading, a blank line ends a paragraph (lib/journal.ts, parseBody)
  body_fr text not null check (char_length(body_fr) between 1 and 40000),
  body_en text not null default '' check (char_length(body_en) <= 40000),
  -- on the site, an article needs its English too
  check (status = 'hidden' or (title_en <> '' and description_en <> '' and body_en <> '')),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index journal_articles_listing on public.journal_articles (published_on desc) where status <> 'hidden';
create trigger journal_articles_version before update on public.journal_articles for each row execute function public.bump_version();
create trigger journal_articles_activity after insert or update or delete on public.journal_articles for each row execute function public.log_activity();

alter table public.journal_articles enable row level security;
create policy "everyone reads articles on the site" on public.journal_articles for select to anon, authenticated
  using (status <> 'hidden' or public.is_team());
create policy "team writes articles" on public.journal_articles for insert to authenticated with check (public.is_team());
create policy "team edits articles" on public.journal_articles for update to authenticated using (public.is_team()) with check (public.is_team());
create policy "manager deletes articles" on public.journal_articles for delete to authenticated using (public.is_manager());
revoke all on public.journal_articles from anon, authenticated;
grant select on public.journal_articles to anon, authenticated;
grant insert, update, delete on public.journal_articles to authenticated;

insert into public.journal_articles (slug, status, published_on, room, title_fr, title_en, description_fr, description_en, body_fr, body_en) values
  ('hauteur-miroir-salle-de-bain',
   'draft',
   '2026-11-18',
   'salle-de-bain',
   'À quelle hauteur poser un miroir de salle de bain ?',
   'How high should a bathroom mirror hang?',
   'Les repères simples pour placer un miroir au-dessus de la vasque : hauteur du bas, du haut, largeur et éclairage.',
   'Simple rules for placing a mirror above the basin: bottom edge, top edge, width and lighting.',
   'C’est la question qu’on nous pose le plus. Il n’y a pas une seule bonne réponse, mais quelques repères qui marchent dans presque toutes les salles de bain.

## Le bas du miroir

Comptez 15 à 25 cm au-dessus de la vasque ou du robinet. Plus bas, il se tache d’éclaboussures ; plus haut, les enfants ne s’y voient plus.

## Le haut du miroir

Visez environ 1,90 m du sol. Ainsi, la personne la plus grande de la maison voit son visage entier sans se baisser.

## La largeur

Un peu moins large que le meuble vasque : laissez quelques centimètres de chaque côté. Pour un plan à deux vasques, deux miroirs identiques ou un grand miroir organique fonctionnent tous les deux.

## La lumière

Une LED en façade éclaire le visage sans ombre, utile pour se raser ou se maquiller. Le rétroéclairage crée un halo doux sur le mur. Avec un film anti-buée, plus besoin d’essuyer après la douche.

Dans le configurateur 3D, choisissez la salle de bain : la hauteur proposée suit ces repères, et vous pouvez la déplacer au centimètre près.',
   'It is the question we are asked most. There is no single right answer, but a few rules work in almost every bathroom.

## The bottom edge

Allow 15 to 25 cm above the basin or the tap. Lower, it gets splashed; higher, children can no longer see themselves.

## The top edge

Aim for about 1.90 m from the floor. That way the tallest person in the house sees their whole face without bending.

## The width

A little narrower than the vanity unit: leave a few centimetres on each side. For a double basin, two matching mirrors or one large organic mirror both work.

## The light

Front LEDs light the face without shadows, useful for shaving or make-up. Backlighting creates a soft halo on the wall. With an anti-fog film, no more wiping after a shower.

In the 3D configurator, choose the bathroom: the suggested height follows these rules, and you can move it to the centimetre.'),
  ('miroir-petite-entree',
   'draft',
   '2026-11-18',
   'entree',
   'Quel miroir pour une petite entrée ?',
   'Which mirror for a small hallway?',
   'Agrandir un couloir étroit, apporter de la lumière, se voir avant de sortir : comment choisir la forme et la taille.',
   'Widen a narrow hallway, bring in light, check yourself before going out: how to choose the shape and size.',
   'Une entrée étroite paraît deux fois plus large avec le bon miroir. Le tout est de ne pas l’encombrer.

## Vertical plutôt que large

Dans un couloir, un miroir haut et étroit (une arche, une capsule) agrandit sans prendre de place. Un miroir de 60 × 160 cm suffit pour se voir presque entier.

## Au-dessus d’une console

S’il y a une console, le miroir est un peu moins large qu’elle, son bas à 15–20 cm du plateau. On y pose les clés, on y jette un dernier regard.

## Chercher la lumière

Placez-le face ou à côté d’une fenêtre, d’une porte vitrée ou d’une applique : il renvoie la lumière au fond du couloir.

## Le cadre

Laiton brossé pour une entrée chaleureuse, chêne clair pour une ambiance douce, sans cadre pour une entrée très étroite où l’on veut que le miroir disparaisse.',
   'A narrow hallway looks twice as wide with the right mirror. The trick is not to clutter it.

## Tall rather than wide

In a corridor, a tall narrow mirror (an arch, a capsule) widens without taking up space. A 60 × 160 cm mirror is enough to see almost all of yourself.

## Above a console

If there is a console, the mirror is a little narrower than it, its bottom 15–20 cm above the top. Keys go down, one last look goes up.

## Find the light

Put it facing or beside a window, a glazed door or a wall light: it carries the light to the end of the hallway.

## The frame

Brushed brass for a warm entrance, light oak for a soft feel, frameless for a very narrow hallway where you want the mirror to disappear.'),
  ('miroirs-salon-de-coiffure',
   'draft',
   '2026-11-18',
   'salon-de-coiffure',
   'Miroirs de salon de coiffure : le guide',
   'Hair salon mirrors: a guide',
   'Taille, hauteur, éclairage et série : ce qu’il faut savoir avant d’équiper les postes d’un salon de coiffure ou d’un barbier.',
   'Size, height, lighting and series: what to know before fitting out the stations of a hair salon or barber.',
   'Dans un salon, le miroir est un outil de travail et la première chose que voit le client. Il doit être juste, et identique d’un poste à l’autre.

## La taille d’un poste

En général 60 à 80 cm de large et 100 à 120 cm de haut. Le bas vers 90–100 cm du sol, pour qu’un client assis se voie des épaules jusqu’au-dessus de la tête.

## La lumière qui dit la vérité

Une LED en façade à lumière neutre montre la couleur des cheveux comme à la lumière du jour. Une lumière trop chaude fausse les blonds et les colorations.

## La série

Même forme, même cadre, même hauteur : un mur de miroirs identiques donne tout de suite une image soignée. On fabrique et on pose tous les postes ensemble.

## La pose

Fixations renforcées et verre de sécurité, câbles cachés derrière le miroir. On peut poser en dehors des heures d’ouverture.',
   'In a salon, the mirror is a working tool and the first thing the client sees. It must be accurate, and identical from one station to the next.

## The size of a station

Usually 60 to 80 cm wide and 100 to 120 cm tall. The bottom around 90–100 cm from the floor, so a seated client sees from the shoulders to above the head.

## Light that tells the truth

Front LEDs with neutral light show hair colour as it looks in daylight. Light that is too warm distorts blondes and colour work.

## The series

Same shape, same frame, same height: a wall of matching mirrors looks cared for at once. We make and fit every station together.

## Fitting

Reinforced fixings and safety glass, cables hidden behind the mirror. We can fit outside opening hours.'),
  ('retroeclairage-ou-led-facade',
   'draft',
   '2026-11-18',
   null,
   'Rétroéclairage ou LED en façade : que choisir ?',
   'Backlit or front-lit LEDs: which to choose?',
   'Les deux façons d’éclairer un miroir, ce qu’elles changent, et la teinte de lumière à choisir selon la pièce.',
   'The two ways to light a mirror, what they change, and which light tone to choose for each room.',
   'Un miroir lumineux peut éclairer le mur ou éclairer votre visage. Ce n’est pas la même chose, et ça ne sert pas au même moment.

## Le rétroéclairage

Les LED sont derrière le miroir et dessinent un halo sur le mur. La lumière est douce, décorative, parfaite le soir ou en veilleuse. Elle éclaire peu le visage.

## La LED en façade

Un bandeau dépoli dans le verre éclaire vers vous. Pas d’ombre sous les yeux ni sous le menton : c’est la lumière qu’il faut pour se maquiller, se raser, ou dans un salon de coiffure.

## La teinte

Chaude pour une chambre ou une ambiance du soir, neutre pour la salle de bain et les salons (elle montre les vraies couleurs), froide pour un style très contemporain.

Dans le configurateur, passez de l’un à l’autre et activez « Voir le soir » pour comparer.',
   'A lit mirror can light the wall or light your face. It is not the same thing, and it is not useful at the same moment.

## Backlighting

The LEDs sit behind the mirror and draw a halo on the wall. The light is soft and decorative, perfect in the evening or as a night light. It lights the face very little.

## Front LEDs

A frosted band in the glass lights towards you. No shadows under the eyes or chin: it is the light you need for make-up, shaving, or in a hair salon.

## The tone

Warm for a bedroom or an evening mood, neutral for bathrooms and salons (it shows true colours), cool for a very contemporary style.

In the configurator, switch from one to the other and turn on “See it in the evening” to compare.');
