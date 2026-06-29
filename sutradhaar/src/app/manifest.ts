import type { MetadataRoute } from "next";

/** PWA manifest (served at /manifest.webmanifest) — field-first installable app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sutradhaar — Plant Brain",
    short_name: "Sutradhaar",
    description: "Graph-backed industrial knowledge copilot for the field and the desk.",
    start_url: "/",
    display: "standalone",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    orientation: "any",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
