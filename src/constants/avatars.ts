export const AVATAR_OPTIONS = [
  { id: "avatar-1", name: "Astronauta", url: "/avatars/astronaut.webp" },
  { id: "avatar-2", name: "Pirata", url: "/avatars/pirata.webp" },
  { id: "avatar-3", name: "Detective", url: "/avatars/detective.webp" },
  { id: "avatar-4", name: "Chef", url: "/avatars/chef.webp" },
  { id: "avatar-5", name: "Médico", url: "/avatars/medico.webp" },
  { id: "avatar-6", name: "Artista", url: "/avatars/artista.webp" },
  { id: "avatar-7", name: "Soldado", url: "/avatars/soldado.webp" },
  { id: "avatar-8", name: "Villano", url: "/avatars/villano.webp" },
];

export const AVATAR_URLS: string[] = AVATAR_OPTIONS.map((a) => a.url);

export const getAvatarUrlById = (id: string): string | undefined =>
  AVATAR_OPTIONS.find((a) => a.id === id)?.url;
