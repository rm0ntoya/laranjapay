-- Preferência de logout automático por inatividade (só vale no navegador; no PWA
-- instalado a sessão dura 90 dias deslizantes e ignora estas colunas).
-- Default 5 minutos = exatamente o que useIdleTimeout já fazia hardcoded antes desta
-- feature. NÃO usar 480 aqui: afrouxaria de 5min para 8h a sessão de todo mundo em silêncio.
ALTER TABLE users ADD COLUMN IF NOT EXISTS auto_logout_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS auto_logout_minutes integer NOT NULL DEFAULT 5;
