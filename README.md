# NEOX CAR PK

NEOX CAR game project imported from the original `awxxdsxe-arch/neox-car` source. The game runtime, brand files, configuration, and main player car model are in this repository.

## Run locally

```sh
npm ci
npm run dev
```

Build for Vercel with `npm run build`; output is `dist/`.

## Multiplayer

Press **Multiplayer** at the top of the game to open the in-game lobby. A host can create a private drive and share its 12-character invitation code; the second player enters that code and the host admits them. The game uses a short-lived private room, a one-time PIN, and peer-to-peer car-state exchange. No account or chat is needed.

The Vercel API route proxies to the `drive` Supabase Edge Function. Its database migrations and function source are included under `supabase/`.

## Original graphics and assets

The main player car model is copied into this repository. Remaining original car models, map models, textures, sound and photo plates are served through the Vercel asset rewrites from the original NEOX CAR asset deployment; their model, texture and image endpoints were checked successfully.

## Source and licenses

The game source and its MIT license are carried over from `awxxdsxe-arch/neox-car`. Third-party dependencies retain their respective license notices.
