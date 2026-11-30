# Aplikasi Kasir Toko ATK — PHP (FrankenPHP) untuk Vercel Container Runtime
FROM dunglas/frankenphp:1-php8.4-alpine

# Ekstensi tambahan: PostgreSQL (Supabase) dan zip (laporan Excel)
RUN install-php-extensions pdo_pgsql zip opcache

WORKDIR /app
RUN cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"
COPY docker/php.ini $PHP_INI_DIR/conf.d/zz-toko.ini
COPY Caddyfile /etc/caddy/Caddyfile
COPY . /app/public

ENV PORT=80
CMD ["frankenphp", "run", "--config", "/etc/caddy/Caddyfile"]
