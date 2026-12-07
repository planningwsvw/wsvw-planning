-- =====================================================================
-- WSVW Planningtool - migratie 002: startgegevens zonder persoonsgegevens
-- Teams, vloot en tarieven uit mockup v36. Leden volgen later.
-- =====================================================================

insert into public.teams (naam, kleur, boottype) values
  ('Optimist A',   '#003679', 'eenmans'),
  ('Optimist B',   '#0C8599', 'eenmans'),
  ('Optimist C-B', '#7048E8', 'eenmans'),
  ('Splash A',     '#2F9E44', 'eenmans'),
  ('Splash B',     '#E67700', 'eenmans'),
  ('RS Feva',      '#1971C2', 'tweemans');

insert into public.ribs (nummer, naam, type, motor, vermogen, wegtrailer, status) values
  (1,  'Zodiac',                 'Zodiac',       '',       '',      'ja',  'beschikbaar'),
  (2,  'Marshall',               'Marshall M60', '',       '',      'ja',  'beschikbaar'),
  (6,  'Sjoerd',                 'Joker 570',    'Yamaha', '50 pk', 'ja',  'beschikbaar'),
  (7,  'Joker Grijs',            'Joker',        '',       '',      'ja',  'beschikbaar'),
  (8,  'Rode havenmeesterboot',  'With 485',     'Yamaha', '15 pk', 'nee', 'beschikbaar'),
  (9,  'Marshall 30',            'Marshall 30',  '',       '',      'nee', 'beschikbaar'),
  (10, 'Witte 9.9',              'Valliant 385', '',       '',      '',    'beschikbaar'),
  (11, 'Joker Oranje',           'Joker 570',    'Yamaha', '60 pk', 'ja',  'beschikbaar'),
  (12, 'Frits',                  'Grand 420',    'Honda',  '30 pk', 'ja',  'beschikbaar'),
  (13, 'Jet',                    'Grand 420',    'Honda',  '30 pk', 'ja',  'beschikbaar'),
  (14, 'Arjan',                  'Grand 470',    'Honda',  '50 pk', 'ja',  'beschikbaar'),
  (15, 'Durk-Jan',               'Grand 470',    'Honda',  '50 pk', 'ja',  'beschikbaar'),
  (16, 'Leender Muller',         'Zodiac',       'Yamaha', '50 pk', 'ja',  'beschikbaar'),
  (0,  'Witte Havenmeesterboot', '',             '',       '',      'nee', 'beschikbaar');

insert into public.tarieven
  (geldig_vanaf, eenmans_haven, eenmans_buiten, tweemans_haven, tweemans_buiten, rib_gebruik)
values
  ('2026-01-01', 21.00, 17.50, 15.75, 13.25, 10.00);
