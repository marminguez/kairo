import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  poweredByHeader: false,
  async headers() {
    // Cabeceras de seguridad para toda la web.
    const base = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      // El enlace del paciente lleva su token en la URL: no se envía a otras webs al pulsar un enlace.
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    ];
    // Producto (datos de pacientes): no se puede incrustar en otras webs, las respuestas de la API no se guardan en caché
    // y solo esta web puede usar el micrófono. La demo sigue pudiéndose incrustar en la presentación.
    const product = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=()" },
    ];
    return [
      { source: "/:path*", headers: base },
      { source: "/producto", headers: product },
      { source: "/producto/:path*", headers: product },
      { source: "/p/:path*", headers: product },
      { source: "/api/producto/:path*", headers: [...product, { key: "Cache-Control", value: "no-store" }] },
    ];
  },
  // El Libro de Kairo se lee como página de la web; el PDF se descarga desde dentro del libro.
  async rewrites() {
    return [{ source: "/libro", destination: "/libro.html" }];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
