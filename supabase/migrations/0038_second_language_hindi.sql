-- Hindi as a second language (owner, 31 Dec).

alter table public.events drop constraint events_second_lang;
alter table public.events add constraint events_second_lang check (second_lang is null or second_lang in ('mr', 'hi'));
